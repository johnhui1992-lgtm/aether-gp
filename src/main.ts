import * as THREE from 'three';
import gsap from 'gsap';
import { CIRCUIT_CATALOG, CircuitId, SkyCircuit } from './track';
import { F1SimcadeEngine } from './physics';
import { RapierPhysicsWorld } from './rapierWorld';
import { attachHeroV3Glb, createGranblueRacerMesh, CarRig } from './carMesh';
import { createSkyPortGarage } from './garageScene';
import { AirshipHangarState, IslandWorldInfo, SKY_ISLANDS } from './hangarState';
import { AirshipSkyWorld, AirshipTelemetry } from './airshipWorld';
import { AetherAudio } from './audio';
import {
  ACTION_LABELS,
  ActionId,
  CameraComfort,
  InputDevice,
  InputManager,
  PedalStyle,
  REBINDABLE_ACTIONS,
} from './inputManager';
import { RacingCameraRig, RacingCamMode } from './cameraRig';
import { TyreEffects } from './tyreEffects';
import { GhostCarSystem, RaceSaveSystem } from './saveSystem';
import { TrainingLab } from './trainingLab';
import {
  AERO_PARTS,
  AeroWingId,
  CarSetup,
  ETHER_PARTS,
  EtherCoreId,
  GhostSource,
  SUSPENSION_PARTS,
  SessionMode,
  SuspensionId,
  TYRE_SPECS,
  TyreCompound,
  WeatherMode,
} from './types';

type AppScreen = 'SPLASH' | 'TITLE' | 'AIRSHIP' | 'PADDOCK' | 'BRIEFING' | 'RACING' | 'RESULTS' | 'TRAINING';
type PartSlot = 'aeroWing' | 'etherCore' | 'suspension' | 'compound';
type HangarCamPreset = 'hero' | 'front' | 'rear' | 'orbit';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const canvas = $<HTMLCanvasElement>('game-canvas');
const minimapCanvas = $<HTMLCanvasElement>('minimap');
const minimapCtx = minimapCanvas.getContext('2d')!;
const briefingMapCanvas = $<HTMLCanvasElement>('briefing-map');
const briefingMapCtx = briefingMapCanvas.getContext('2d')!;

const splashUi = $<HTMLElement>('splash-ui');
const titleUi = $<HTMLElement>('title-ui');
const airshipUi = $<HTMLElement>('airship-ui');
const bridgeDrawer = $<HTMLElement>('bridge-drawer');
const starmapModal = $<HTMLElement>('starmap-modal');
const photoModeBar = $<HTMLElement>('photo-mode-bar');
const telescopeUi = $<HTMLElement>('telescope-ui');
const arrivalToast = $<HTMLElement>('airship-arrival-toast');
const paddockUi = $<HTMLElement>('paddock-ui');
const briefingUi = $<HTMLElement>('briefing-ui');
const racingUi = $<HTMLElement>('racing-ui');
const pauseUi = $<HTMLElement>('pause-ui');
const resultsUi = $<HTMLElement>('results-ui');
const trainingUi = $<HTMLElement>('training-ui');
const settingsOverlay = $<HTMLElement>('settings-overlay');
const mfdPanel = $<HTMLElement>('hud-mfd');

// --- Scene & Renderer ---
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true, // Enables crisp 1-click PNG Photo Mode snapshots
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

function clearUiFocus(): void {
  const el = document.activeElement as HTMLElement | null;
  if (el && el !== document.body && typeof el.blur === 'function') {
    el.blur();
  }
  window.focus();
}

const webglLostToast = $<HTMLElement>('webgl-lost-toast');
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  webglLostToast.classList.remove('hidden');
});
canvas.addEventListener('webglcontextrestored', () => {
  webglLostToast.classList.add('hidden');
  lastTime = performance.now();
});

function createGranblueStudioEnvMap(r: THREE.WebGLRenderer): THREE.Texture {
  // Custom Granblue Sky-Horizon Studio PMREM:
  // Deep sapphire zenith + warm golden horizon band + overhead automotive softboxes + rich dark lower ground bounce
  // Makes antique champagne gold reflect deep bronze shadows + bright highlights instead of sterile white washout!
  const envScene = new THREE.Scene();
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 256);
  skyGrad.addColorStop(0.0, '#0d3178');   // Deep royal sapphire zenith
  skyGrad.addColorStop(0.28, '#2b77c9');  // Luminous Granblue sky
  skyGrad.addColorStop(0.46, '#9ed9ff');  // Bright cloud horizon upper
  skyGrad.addColorStop(0.51, '#ffdfa3');  // Warm golden-hour horizon gleam
  skyGrad.addColorStop(0.56, '#233554');  // Horizon shadow line (gives gold dramatic metallic contrast!)
  skyGrad.addColorStop(0.76, '#0f1b2e');  // Deep obsidian-slate lower bounce
  skyGrad.addColorStop(1.0, '#070c16');   // Ground core
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, 512, 256);

  // Crisp automotive studio softbox reflection strips + warm golden sun disc
  ctx.fillStyle = 'rgba(255, 248, 232, 0.92)';
  ctx.fillRect(46, 36, 150, 22);
  ctx.fillRect(290, 42, 165, 20);
  ctx.fillStyle = 'rgba(186, 230, 253, 0.85)';
  ctx.fillRect(150, 82, 210, 14);

  const sunGrad = ctx.createRadialGradient(380, 122, 4, 380, 122, 48);
  sunGrad.addColorStop(0.0, 'rgba(255, 246, 214, 1.0)');
  sunGrad.addColorStop(0.45, 'rgba(255, 214, 138, 0.65)');
  sunGrad.addColorStop(1.0, 'rgba(255, 214, 138, 0.0)');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(380, 122, 48, 0, Math.PI * 2);
  ctx.fill();

  const eqTex = new THREE.CanvasTexture(c);
  eqTex.colorSpace = THREE.SRGBColorSpace;
  const domeGeo = new THREE.SphereGeometry(20, 32, 16);
  const domeMat = new THREE.MeshBasicMaterial({ map: eqTex, side: THREE.BackSide });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  const pmrem = new THREE.PMREMGenerator(r);
  const rt = pmrem.fromScene(envScene, 0.02);
  pmrem.dispose();
  domeGeo.dispose();
  domeMat.dispose();
  eqTex.dispose();
  return rt.texture;
}

const scene = new THREE.Scene();
const heroEnvTex = createGranblueStudioEnvMap(renderer);

const drySkyColor = new THREE.Color(0x6ec3f4);
const duskSkyColor = new THREE.Color(0x7ab4df);
const rainSkyColor = new THREE.Color(0x4b6378);
const garageSkyColor = new THREE.Color(0x0b1628);
scene.background = duskSkyColor.clone();
scene.fog = new THREE.FogExp2(0x9bd7f8, 0.00075);

const camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.4, 2400);

const hemiLight = new THREE.HemisphereLight(0xdff4ff, 0x8d7b5c, 1.08);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
sunLight.position.set(220, 320, 140);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.near = 20;
sunLight.shadow.camera.far = 900;
const d = 320;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
scene.add(sunLight);

// --- Independent 3D Garage + Airship Sky-World + Circuit, Engine & Cars ---
const hangarState = new AirshipHangarState();
const garage = createSkyPortGarage();
garage.group.visible = false;
scene.add(garage.group);

const airshipWorld = new AirshipSkyWorld();
airshipWorld.group.visible = true;
scene.add(airshipWorld.group);

let activeCircuitId: CircuitId = 'vegas-strip';
let circuit = new SkyCircuit(activeCircuitId);
let circuitGroup = circuit.buildSceneGroup();
circuitGroup.visible = false;
scene.add(circuitGroup);

let equippedSetup: CarSetup = { ...hangarState.getActivePreset().setup };
const engine = new F1SimcadeEngine(circuit, equippedSetup);
const rapierWorld = new RapierPhysicsWorld();
engine.rapierWorld = rapierWorld;
rapierWorld.init(circuit);
const audio = new AetherAudio();
const saveSystem = new RaceSaveSystem();
const ghostSystem = new GhostCarSystem();
scene.add(ghostSystem.mesh);

const initCar = hangarState.car;
const playerRig: CarRig = createGranblueRacerMesh(initCar.primaryHex, initCar.secondaryHex, initCar.goldHex);
playerRig.root.visible = false;
scene.add(playerRig.root);
void attachHeroV3Glb(playerRig, `${import.meta.env.BASE_URL}models/aether_01_v3.glb`, heroEnvTex).catch((err) => {
  console.warn('[AETHER-01] Failed to load Blender V3 GLB, keeping procedural fallback:', err);
});

const rivalRigs = new Map<string, CarRig>();
function syncRivalRigs(showRivals = true): void {
  const activeIds = new Set(engine.rivals.map((r) => r.id));
  for (const [id, rig] of rivalRigs.entries()) {
    rig.root.visible = showRivals && activeIds.has(id);
  }
  for (const r of engine.rivals) {
    let rig = rivalRigs.get(r.id);
    if (!rig) {
      rig = createGranblueRacerMesh(r.primaryHex, 0x1e293b, r.accentHex, false);
      scene.add(rig.root);
      rivalRigs.set(r.id, rig);
    }
    rig.root.visible = showRivals;
  }
}
syncRivalRigs(false);

// Rain particles
const rainCount = 900;
const rainPositions = new Float32Array(rainCount * 3);
for (let i = 0; i < rainCount; i++) {
  rainPositions[i * 3] = (Math.random() - 0.5) * 120;
  rainPositions[i * 3 + 1] = Math.random() * 45;
  rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 120;
}
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
const rainPoints = new THREE.Points(
  rainGeo,
  new THREE.PointsMaterial({ color: 0xdbeafe, size: 0.35, transparent: true, opacity: 0.65 })
);
rainPoints.visible = false;
scene.add(rainPoints);

// --- Core Systems: Input, Camera Rig & Tyre VFX ---
const inputManager = new InputManager();
const input = inputManager.state;
const cameraRig = new RacingCameraRig();
const tyreEffects = new TyreEffects();
scene.add(tyreEffects.points);

// --- App Screen-Stack & State ---
let screenMode: AppScreen = 'SPLASH';
let activeSessionMode: SessionMode = 'RACE';
let ghostSource: GhostSource = 'REFERENCE';
let activeSlot: PartSlot = 'aeroWing';
let hoveredSetup: CarSetup | null = null;
let hangarCamPreset: HangarCamPreset = 'hero';
let hangarOrbitAngle = 0.68;
let hangarOrbitPitch = 0.24;

let bridgeDrawerOpen = false;
let starMapOpen = false;
let pauseOpen = false;
let settingsOpen = false;
let photoMode = false;

let titleFocusIdx = 0;
let pauseFocusIdx = 0;
let briefingReturnTo: 'TITLE' | 'AIRSHIP' | 'PADDOCK' = 'AIRSHIP';
let trainingReturnTo: 'AIRSHIP' | 'PADDOCK' | 'BRIEFING' = 'AIRSHIP';

let lastAirshipTelem: AirshipTelemetry | null = null;
let airshipUiTimer = 0;
let cameraMode: RacingCamMode = 'CHASE';
let selectedWeatherMode: WeatherMode = 'DRY';
let racingLineVisible = true;
let ghostVisible = true;
let newPbFlash = 0;
let raceNewPbAchieved = false;
let finishShown = false;
let mfdHideTimer = 0;
let lbUpdateTimer = 0;
let briefingOrbitAngle = 0.4;
let resultsOrbitAngle = 0.6;

const STINGER_TIPS = [
  '提示：在彎前輕煞貼緊內線路肩，出彎瞬間可觸發 PERFECT APEX 回復以太電量',
  '提示：浮空艇自動巡航期間可以隨時進入機庫換裝或特訓，抵達碼頭會即時通知',
  '提示：完成神經特訓室三項挑戰，可將 22 車正賽起跑格由 P20 升上桿位 P1',
  '提示：長按 Shift 可啟用 55% 精細踏板模式，雨戰過彎更穩定唔易鎖死',
  '提示：喺自由練習模式可開啟官方完美基準影子車，學習最佳煞車點與走線',
];
let stingerTipCursor = 0;

// --- Delegated Commercial UI Hover SFX (Throttled) ---
let lastHoverSfx = 0;
document.addEventListener(
  'pointerenter',
  (e) => {
    const target = e.target as HTMLElement | null;
    if (!target || typeof target.closest !== 'function') return;
    const interactive = target.closest(
      'button:not(:disabled), .title-item, .bridge-tile, .car-slot-btn, .part-card, .brief-chip, .pause-item, .cam-preset-btn, .settings-tab, .seg-btn, .compass-chip'
    );
    if (!interactive) return;
    const now = performance.now();
    if (now - lastHoverSfx > 55) {
      lastHoverSfx = now;
      audio.playHover();
    }
  },
  true
);

function computeTrackBounds(c: SkyCircuit) {
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (const s of c.samples) {
    if (s.point.x < minX) minX = s.point.x;
    if (s.point.x > maxX) maxX = s.point.x;
    if (s.point.z < minZ) minZ = s.point.z;
    if (s.point.z > maxZ) maxZ = s.point.z;
  }
  return { minX, maxX, minZ, maxZ };
}
let trackBounds = computeTrackBounds(circuit);

function syncActiveGhost(): void {
  const rec = saveSystem.getRecord(activeCircuitId);
  const useRef = ghostSource === 'REFERENCE';
  ghostSystem.setStyle(useRef);
  if (useRef) {
    ghostSystem.loadGhost(circuit.buildReferenceGhostFrames());
  } else {
    ghostSystem.loadGhost(rec?.ghost ?? null);
  }
  const briefGhostBtn = document.getElementById('btn-briefing-ghost');
  if (briefGhostBtn) {
    briefGhostBtn.textContent = useRef
      ? `👻 影子車來源：官方基準 (${circuit.referenceLapSec.toFixed(1)}s)`
      : rec
        ? `👻 影子車來源：個人 PB (${rec.bestLapSec.toFixed(1)}s)`
        : '👻 影子車來源：個人 PB（尚無紀錄）';
  }
  syncPauseLabels();
}

function syncQualifyingGridUI(): number {
  const q = trainingLab.getQualifyingSummary();
  const preset = hangarState.getActivePreset();
  const titleCar = document.getElementById('title-car-line');
  if (titleCar) titleCar.innerHTML = `機體：<strong>${hangarState.car.name} · ${preset.name}</strong>`;
  const titleGrid = document.getElementById('title-grid-line');
  if (titleGrid) titleGrid.innerHTML = `排位：<strong>P${q.gridPosition}</strong>`;
  const briefCar = document.getElementById('briefing-car-name');
  if (briefCar) briefCar.textContent = `${hangarState.car.name} · ${preset.name} (${preset.tag})`;
  const briefGrid = document.getElementById('briefing-grid-badge');
  if (briefGrid) briefGrid.textContent = `P${q.gridPosition}`;
  return q.gridPosition;
}

function drawBriefingTrackMap(): void {
  const w = briefingMapCanvas.width;
  const h = briefingMapCanvas.height;
  briefingMapCtx.clearRect(0, 0, w, h);

  const pad = 12;
  const scale = Math.min(
    (w - pad * 2) / Math.max(1, trackBounds.maxX - trackBounds.minX),
    (h - pad * 2) / Math.max(1, trackBounds.maxZ - trackBounds.minZ)
  );
  const ox = (w - (trackBounds.maxX - trackBounds.minX) * scale) * 0.5;
  const oz = (h - (trackBounds.maxZ - trackBounds.minZ) * scale) * 0.5;
  const toMap = (x: number, z: number): [number, number] => [
    ox + (x - trackBounds.minX) * scale,
    oz + (z - trackBounds.minZ) * scale,
  ];

  // Outer golden glow
  briefingMapCtx.beginPath();
  for (let i = 0; i < circuit.samples.length; i += 3) {
    const [mx, my] = toMap(circuit.samples[i].point.x, circuit.samples[i].point.z);
    if (i === 0) briefingMapCtx.moveTo(mx, my);
    else briefingMapCtx.lineTo(mx, my);
  }
  briefingMapCtx.closePath();
  briefingMapCtx.strokeStyle = 'rgba(245, 216, 150, 0.28)';
  briefingMapCtx.lineWidth = 7;
  briefingMapCtx.stroke();

  briefingMapCtx.strokeStyle = '#f5d896';
  briefingMapCtx.lineWidth = 2.4;
  briefingMapCtx.stroke();

  // DRS highlight
  briefingMapCtx.beginPath();
  let started = false;
  for (let i = 0; i < circuit.samples.length; i += 2) {
    if (circuit.isInDrsZone(i / circuit.samples.length)) {
      const [mx, my] = toMap(circuit.samples[i].point.x, circuit.samples[i].point.z);
      if (!started) {
        briefingMapCtx.moveTo(mx, my);
        started = true;
      } else {
        briefingMapCtx.lineTo(mx, my);
      }
    }
  }
  briefingMapCtx.strokeStyle = '#38bdf8';
  briefingMapCtx.lineWidth = 3;
  briefingMapCtx.stroke();

  // Start/Finish marker
  const [sx, sy] = toMap(circuit.samples[0].point.x, circuit.samples[0].point.z);
  briefingMapCtx.fillStyle = '#ffffff';
  briefingMapCtx.beginPath();
  briefingMapCtx.arc(sx, sy, 3.6, 0, Math.PI * 2);
  briefingMapCtx.fill();
}

let autoWetTyreOverride = false;

function syncBriefingUI(): void {
  const meta = CIRCUIT_CATALOG[activeCircuitId];
  $<HTMLElement>('briefing-circuit-name').textContent = meta.name;
  $<HTMLElement>('briefing-circuit-tag').textContent = `${meta.tag} · ${meta.desc}`;
  $<HTMLElement>('briefing-ref-lap').textContent = `${circuit.referenceLapSec.toFixed(2)}s`;
  const rec = saveSystem.getRecord(activeCircuitId);
  $<HTMLElement>('briefing-pb-lap').textContent = rec ? `${rec.bestLapSec.toFixed(2)}s` : '尚無紀錄';

  document.querySelectorAll<HTMLButtonElement>('#briefing-weather-seg .brief-chip').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.briefWeather === selectedWeatherMode);
  });
  document.querySelectorAll<HTMLButtonElement>('#briefing-mode-seg .brief-chip').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.briefMode === activeSessionMode);
  });

  syncQualifyingGridUI();

  // Dynamic Practice vs Grand Prix copy on Pre-Race Briefing
  const isPractice = activeSessionMode === 'PRACTICE';
  $<HTMLElement>('briefing-laps-label').textContent = isPractice ? '練習圈數' : '正賽圈數';
  $<HTMLElement>('briefing-laps-val').textContent = isPractice ? '不限圈數 ∞' : '5 LAPS';
  $<HTMLElement>('briefing-grid-eyebrow').textContent = isPractice ? 'REFERENCE TARGET' : 'QUALIFYING GRID';
  if (isPractice) {
    $<HTMLElement>('briefing-grid-badge').textContent = `${circuit.referenceLapSec.toFixed(1)}s`;
  }
  $<HTMLButtonElement>('btn-briefing-launch').textContent = isPractice
    ? '駛離維修區 · START PRACTICE ❯❯'
    : '發車就位 · LAUNCH TO GRID ❯❯';

  // Rain auto-INTER tyre banner (does not overwrite saved Hangar preset)
  const wetBanner = $<HTMLElement>('briefing-wet-banner');
  const needsAutoWet = selectedWeatherMode === 'RAIN' && equippedSetup.compound !== 'INTER';
  wetBanner.classList.toggle('hidden', !needsAutoWet);
  if (needsAutoWet) {
    wetBanner.classList.toggle('keep-dry', autoWetTyreOverride);
    $<HTMLElement>('briefing-wet-text').innerHTML = autoWetTyreOverride
      ? '⚠️ 已選擇維持 <strong>乾地光頭胎</strong> 出賽（暴雨濕地抓地力將大幅下降）'
      : '🌧️ 暴雨自動換上 <strong>半雨胎 (INTER)</strong>（唔會改動你嘅機庫配置）';
    $<HTMLButtonElement>('btn-briefing-keep-dry').textContent = autoWetTyreOverride ? '改用半雨胎' : '維持乾胎';
  }

  syncActiveGhost();
  drawBriefingTrackMap();
}

function switchCircuit(nextId: CircuitId): void {
  activeCircuitId = nextId;
  scene.remove(circuitGroup);
  circuit = new SkyCircuit(nextId);
  circuitGroup = circuit.buildSceneGroup();
  circuitGroup.visible = screenMode === 'RACING' || screenMode === 'BRIEFING' || screenMode === 'RESULTS';
  circuit.setRacingLineVisible(racingLineVisible);
  scene.add(circuitGroup);
  trackBounds = computeTrackBounds(circuit);
  engine.setCircuit(circuit);
  rapierWorld.init(circuit);
  const gridPos = syncQualifyingGridUI();
  engine.resetRace(equippedSetup, selectedWeatherMode, false, activeSessionMode, gridPos);
  syncRivalRigs(screenMode === 'RACING' || screenMode === 'RESULTS');
  syncBriefingUI();
}

engine.onLapCompleted = (lapTime: number) => {
  const frames = ghostSystem.getRecordedFrames();
  const isNewPb = saveSystem.saveBestLap(activeCircuitId, lapTime, frames);
  if (isNewPb) {
    newPbFlash = 2.6;
    raceNewPbAchieved = true;
    if (ghostSource === 'PB') {
      syncActiveGhost();
    }
  }
  ghostSystem.startNewLap();
};

const trainingLab = new TrainingLab(
  () => {
    audio.playBack();
    if (trainingReturnTo === 'BRIEFING') enterBriefing(briefingReturnTo);
    else if (trainingReturnTo === 'PADDOCK') enterPaddock();
    else enterAirship();
  },
  {
    onBeep: (isGo) => audio.playStartBeep(isGo),
    onHit: (good) => (good ? audio.playConfirm() : audio.playBack()),
  }
);

function setActiveWorld(world: 'GARAGE' | 'AIRSHIP' | 'CIRCUIT'): void {
  garage.group.visible = world === 'GARAGE';
  airshipWorld.group.visible = world === 'AIRSHIP';
  circuitGroup.visible = world === 'CIRCUIT';
  playerRig.root.visible = world === 'GARAGE' || (world === 'CIRCUIT' && screenMode !== 'BRIEFING');
  syncRivalRigs(world === 'CIRCUIT' && (screenMode === 'RACING' || screenMode === 'RESULTS'));
  if (world !== 'CIRCUIT') {
    ghostSystem.mesh.visible = false;
    rainPoints.visible = false;
  }
}

function hideAllScreens(): void {
  splashUi.classList.add('hidden');
  titleUi.classList.add('hidden');
  airshipUi.classList.add('hidden');
  paddockUi.classList.add('hidden');
  briefingUi.classList.add('hidden');
  racingUi.classList.add('hidden');
  pauseUi.classList.add('hidden');
  resultsUi.classList.add('hidden');
  trainingUi.classList.add('hidden');
  photoModeBar.classList.add('hidden');
  telescopeUi.classList.add('hidden');
  starmapModal.classList.add('hidden');
  bridgeDrawer.classList.add('closed');
  bridgeDrawerOpen = false;
  starMapOpen = false;
  pauseOpen = false;
  photoMode = false;
  telescopeMode = false;
  telescopeLockedId = null;
}

// --- Diagonal Stinger Transition (GSAP GPU-Only Wipe) ---
let stingerTl: gsap.core.Timeline | null = null;

function runStingerTransition(label: string, onSwap: () => void, instant = false): void {
  if (instant) {
    onSwap();
    return;
  }
  const overlay = document.getElementById('scene-transition');
  const blades = overlay?.querySelectorAll('.stinger-blade');
  const content = overlay?.querySelector('.stinger-content');
  const lbl = document.getElementById('scene-transition-label');
  const tip = document.getElementById('scene-transition-tip');
  if (!overlay || !blades || !content) {
    onSwap();
    return;
  }

  if (stingerTl) stingerTl.kill();
  audio.playStinger();
  if (lbl) lbl.textContent = label;
  if (tip) {
    tip.textContent = STINGER_TIPS[stingerTipCursor % STINGER_TIPS.length];
    stingerTipCursor++;
  }

  overlay.classList.add('active');
  gsap.set(overlay, { opacity: 1 });
  gsap.set(blades, { xPercent: -120, skewX: -16 });
  gsap.set(content, { opacity: 0, y: 8 });

  let swapped = false;
  const doSwap = () => {
    if (swapped) return;
    swapped = true;
    onSwap();
  };

  stingerTl = gsap.timeline({
    onComplete: () => {
      overlay.classList.remove('active');
      gsap.set(overlay, { opacity: 0 });
    },
  });

  stingerTl
    .to(blades, { xPercent: 0, duration: 0.24, ease: 'power3.out', stagger: 0.03 })
    .to(content, { opacity: 1, y: 0, duration: 0.14, ease: 'power2.out' }, '-=0.1')
    .call(doSwap)
    .to({}, { duration: 0.14 })
    .to(content, { opacity: 0, y: -6, duration: 0.12, ease: 'power2.in' })
    .to(blades, { xPercent: 125, duration: 0.26, ease: 'power3.inOut', stagger: 0.025 }, '-=0.06');
}

// --- Screen Entry Functions ---
function enterSplash(): void {
  hideAllScreens();
  screenMode = 'SPLASH';
  trainingLab.close();
  clearInputs();
  tyreEffects.clear();
  setActiveWorld('AIRSHIP');
  splashUi.classList.remove('hidden');

  // GSAP Logo Stroke & Stagger Reveal (logo-animation)
  const strokes = splashUi.querySelectorAll<SVGPathElement>('.crest-stroke');
  strokes.forEach((p) => {
    const len = p.getTotalLength ? p.getTotalLength() : 280;
    gsap.fromTo(
      p,
      { strokeDasharray: len, strokeDashoffset: len },
      { strokeDashoffset: 0, duration: 1.05, ease: 'power2.out' }
    );
  });
  gsap.fromTo(
    splashUi.querySelectorAll('.splash-title, .splash-rule, .splash-sub, .splash-prompt'),
    { opacity: 0, y: 14 },
    { opacity: 1, y: 0, duration: 0.55, stagger: 0.09, ease: 'power3.out', delay: 0.15 }
  );
}

// Seamless Zero-Black-Screen Transition: SPLASH <-> TITLE <-> AIRSHIP_HUB
function enterTitle(fromSameWorld = false): void {
  const apply = () => {
    hideAllScreens();
    screenMode = 'TITLE';
    trainingLab.close();
    arrivalToast.classList.add('hidden');
    clearInputs();
    tyreEffects.clear();
    setActiveWorld('AIRSHIP');
    audio.setBgmMood('MENU');
    syncQualifyingGridUI();
    titleUi.classList.remove('hidden');
    updateTitleSelection(titleFocusIdx);

    const sidebar = titleUi.querySelector('.title-sidebar');
    const items = titleUi.querySelectorAll('.title-item');
    if (sidebar) {
      gsap.fromTo(sidebar, { x: -34, opacity: 0 }, { x: 0, opacity: 1, duration: 0.36, ease: 'power3.out' });
    }
    gsap.fromTo(
      items,
      { x: -16, opacity: 0 },
      { x: 0, opacity: 1, duration: 0.28, stagger: 0.055, ease: 'power2.out', delay: 0.08 }
    );
  };

  if (fromSameWorld || screenMode === 'SPLASH' || screenMode === 'AIRSHIP') {
    apply();
  } else {
    runStingerTransition('返回主選單 · TITLE', apply);
  }
}

function enterAirship(fromSameWorld = false): void {
  const apply = () => {
    clearUiFocus();
    hideAllScreens();
    screenMode = 'AIRSHIP';
    trainingLab.close();
    arrivalToast.classList.add('hidden');
    airshipWorld.arrivedIslandNotice = null;
    clearInputs();
    tyreEffects.clear();
    setActiveWorld('AIRSHIP');
    audio.setBgmMood('AIRSHIP');
    airshipUi.classList.remove('hidden');
    airshipUiTimer = 0;

    gsap.fromTo(
      airshipUi.querySelectorAll('.airship-top-left, #airship-compass, .airship-top-right'),
      { y: -12, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.34, stagger: 0.05, ease: 'power3.out' }
    );
  };

  if (fromSameWorld || screenMode === 'TITLE') {
    // Seamless 3D camera dolly from Title right into Airship Deck Hub (zero black screen!)
    const sidebar = titleUi.querySelector('.title-sidebar');
    if (screenMode === 'TITLE' && sidebar) {
      gsap.to(sidebar, {
        x: -36,
        opacity: 0,
        duration: 0.22,
        ease: 'power2.in',
        onComplete: apply,
      });
    } else {
      apply();
    }
  } else {
    runStingerTransition('返回浮空艇甲板 · AIRSHIP HUB', apply);
  }
}

function enterPaddock(instant = false): void {
  runStingerTransition(
    '浮空艇機庫 · SKY-CRAFT HANGAR',
    () => {
      hideAllScreens();
      screenMode = 'PADDOCK';
      hoveredSetup = null;
      trainingLab.close();
      clearInputs();
      tyreEffects.clear();
      setActiveWorld('GARAGE');
      audio.setBgmMood('GARAGE');
      paddockUi.classList.remove('hidden');

      syncPresetBarUI();
      renderPartList();
      renderImpactBars(equippedSetup, null);

      gsap.fromTo(
        paddockUi.querySelector('#paddock-panel'),
        { x: 28, opacity: 0 },
        { x: 0, opacity: 1, duration: 0.32, ease: 'power3.out' }
      );
      gsap.fromTo(
        paddockUi.querySelectorAll('.hangar-topbar, .hangar-cam-bar'),
        { opacity: 0, y: -8 },
        { opacity: 1, y: 0, duration: 0.28, ease: 'power2.out' }
      );
    },
    instant
  );
}

function enterBriefing(from: 'TITLE' | 'AIRSHIP' | 'PADDOCK' = 'AIRSHIP', instant = false): void {
  briefingReturnTo = from;
  const meta = CIRCUIT_CATALOG[activeCircuitId];
  runStingerTransition(
    `賽前簡報 · ${meta.name}`,
    () => {
      hideAllScreens();
      screenMode = 'BRIEFING';
      hoveredSetup = null;
      trainingLab.close();
      arrivalToast.classList.add('hidden');
      clearInputs();
      tyreEffects.clear();
      setActiveWorld('CIRCUIT');
      audio.setBgmMood('MENU');
      briefingUi.classList.remove('hidden');
      syncBriefingUI();

      gsap.fromTo(
        briefingUi.querySelectorAll('.briefing-left, .briefing-bottom-right'),
        { y: 16, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.34, stagger: 0.08, ease: 'power3.out' }
      );
    },
    instant
  );
}

function enterTraining(from: 'AIRSHIP' | 'PADDOCK' | 'BRIEFING' = 'AIRSHIP'): void {
  trainingReturnTo = from;
  runStingerTransition('車手神經特訓室 · NEURO-TRAINING LAB', () => {
    hideAllScreens();
    screenMode = 'TRAINING';
    hoveredSetup = null;
    clearInputs();
    setActiveWorld('GARAGE');
    audio.setBgmMood('GARAGE');
    trainingUi.classList.remove('hidden');
    const backBtn = document.getElementById('btn-training-back');
    if (backBtn) {
      backBtn.textContent =
        from === 'BRIEFING'
          ? '← 返回賽前簡報 [Esc]'
          : from === 'PADDOCK'
            ? '← 返回機庫整備 [Esc]'
            : '← 返回浮空艇甲板 [Esc]';
    }
    trainingLab.open();
  });
}

function launchToTrack(mode: SessionMode = activeSessionMode): void {
  const meta = CIRCUIT_CATALOG[activeCircuitId];
  const label = mode === 'PRACTICE' ? `自由練習 · ${meta.name}` : `22 車大獎賽發車格 · ${meta.name}`;
  audio.unlock();
  audio.playLaunch();
  runStingerTransition(label, () => {
    clearUiFocus();
    hideAllScreens();
    activeSessionMode = mode;
    screenMode = 'RACING';
    hoveredSetup = null;
    finishShown = false;
    raceNewPbAchieved = false;
    newPbFlash = 0;
    lbUpdateTimer = 0;
    resetRaceFeedbackState();
    trainingLab.close();
    arrivalToast.classList.add('hidden');
    mfdPanel.classList.add('hidden');
    racingUi.classList.remove('hidden');
    tyreEffects.clear();
    circuit.setRacingLineVisible(racingLineVisible);

    const gridPos = trainingLab.getQualifyingSummary().gridPosition;
    const launchSetup: CarSetup =
      selectedWeatherMode === 'RAIN' && !autoWetTyreOverride && equippedSetup.compound !== 'INTER'
        ? { ...equippedSetup, compound: 'INTER' }
        : equippedSetup;
    engine.resetRace(launchSetup, selectedWeatherMode, mode === 'RACE', mode, gridPos);
    setActiveWorld('CIRCUIT');
    audio.setBgmMood('RACING');

    const rec = saveSystem.getRecord(activeCircuitId);
    if (rec) engine.telemetry.bestLap = rec.bestLapSec;
    if (mode === 'PRACTICE' && !rec) ghostSource = 'REFERENCE';
    syncActiveGhost();
    ghostSystem.startNewLap();
    cameraRig.reset(engine.heading);
    lastTime = performance.now();
  });
}

function enterResults(): void {
  const t = engine.telemetry;
  screenMode = 'RESULTS';
  pauseOpen = false;
  pauseUi.classList.add('hidden');
  racingUi.classList.add('hidden');
  mfdPanel.classList.add('hidden');
  resultsUi.classList.remove('hidden');
  audio.playVictory();
  audio.setBgmMood('RESULTS');
  resultsOrbitAngle = engine.heading + 0.7;

  const meta = CIRCUIT_CATALOG[activeCircuitId];
  $<HTMLElement>('results-circuit-eyebrow').textContent = `${meta.name} · CLASSIFICATION`;
  $<HTMLElement>('results-mode-tag').textContent = t.sessionMode === 'PRACTICE' ? 'FREE PRACTICE' : '22-CAR GRAND PRIX';

  const pRank = t.finishOrder.findIndex((e) => e.isPlayer) + 1 || t.position;
  const headline =
    t.sessionMode === 'PRACTICE'
      ? '練習完成'
      : pRank === 1
        ? 'P1 VICTORY'
        : pRank <= 3
          ? `P${pRank} PODIUM`
          : `P${pRank} FINISH`;
  $<HTMLElement>('results-headline').textContent = headline;

  const playerRow = t.finishOrder.find((e) => e.isPlayer);
  $<HTMLElement>('results-total-time').textContent = playerRow ? `${playerRow.totalTime.toFixed(2)}s` : `${t.lapTime.toFixed(2)}s`;
  $<HTMLElement>('results-best-lap').textContent = t.bestLap ? `${t.bestLap.toFixed(2)}s` : '--.--s';

  const pbBadge = $<HTMLElement>('results-pb-badge');
  if (raceNewPbAchieved && t.bestLap) {
    const diffRef = t.bestLap - circuit.referenceLapSec;
    const sign = diffRef <= 0 ? '' : '+';
    pbBadge.textContent = `★ NEW PERSONAL BEST (${sign}${diffRef.toFixed(2)}s vs 基準)`;
    pbBadge.classList.remove('hidden');
  } else if (t.bestLap) {
    const diffRef = t.bestLap - circuit.referenceLapSec;
    pbBadge.textContent =
      diffRef <= 0
        ? `超越官方基準 ${Math.abs(diffRef).toFixed(2)}s`
        : `距離官方基準 +${diffRef.toFixed(2)}s`;
    pbBadge.classList.remove('hidden');
  } else {
    pbBadge.classList.add('hidden');
  }

  const leaderTime = t.finishOrder[0]?.totalTime ?? 0;
  $<HTMLElement>('results-list').innerHTML = t.finishOrder
    .map((entry, idx) => {
      const timeStr = idx === 0 ? `${entry.totalTime.toFixed(2)}s` : `+${Math.max(0, entry.totalTime - leaderTime).toFixed(2)}s`;
      return `<li class="${entry.isPlayer ? 'is-player' : ''}"><span>P${idx + 1}</span><span style="color:${entry.isPlayer ? '#fff' : entry.color}">${entry.name}</span><span>${timeStr}</span></li>`;
    })
    .join('');

  gsap.fromTo(
    resultsUi.querySelectorAll('.results-banner, .results-table-wrap, .results-actions'),
    { y: 20, opacity: 0 },
    { y: 0, opacity: 1, duration: 0.42, stagger: 0.1, ease: 'power3.out' }
  );
}

function dockAtIsland(isl: IslandWorldInfo): void {
  audio.playConfirm();
  hangarState.discoverIsland(isl.id);
  airshipWorld.setAutopilot(null);
  arrivalToast.classList.add('hidden');
  selectedWeatherMode = hangarState.getIslandWeather(isl.id);
  autoWetTyreOverride = false;
  if (activeCircuitId !== isl.id) {
    switchCircuit(isl.id);
  }
  enterBriefing('AIRSHIP');
}

// --- Bridge Drawer, Star Map, Pause & Settings Overlay Controls ---
function setBridgeDrawer(open: boolean): void {
  bridgeDrawerOpen = open;
  bridgeDrawer.classList.toggle('closed', !open);
  if (open) audio.playTab();
  else clearUiFocus();
}

function setStarMap(open: boolean): void {
  starMapOpen = open;
  starmapModal.classList.toggle('hidden', !open);
  if (open) {
    setBridgeDrawer(false);
    renderStarMap();
    audio.playTab();
    gsap.fromTo(
      starmapModal.querySelector('.starmap-box'),
      { scale: 0.96, opacity: 0 },
      { scale: 1, opacity: 1, duration: 0.22, ease: 'power2.out' }
    );
  } else {
    clearUiFocus();
  }
}

function renderStarMap(): void {
  const grid = $<HTMLElement>('starmap-grid');
  grid.innerHTML = SKY_ISLANDS.map((isl) => {
    const disc = hangarState.discoveredIslands.has(isl.id);
    const wMode = hangarState.getIslandWeather(isl.id);
    const wTxt = wMode === 'RAIN' ? '🌧️ 暴雨濕地' : wMode === 'DYNAMIC' ? '🌦️ 動態晴轉雨' : '☀️ 黃金晴空';
    const rec = saveSystem.getRecord(isl.id);
    const pbTxt = rec ? `個人最快 ${rec.bestLapSec.toFixed(2)}s` : '尚未紀錄圈速';
    return `
      <div class="island-card${disc ? ' discovered' : ''}">
        <div class="eyebrow">${disc ? '✓ 已探索浮空島' : '未知空域'}</div>
        <h3>${isl.name}</h3>
        <p>地標：${isl.landmarkName}<br/>氣象：${wTxt}<br/>紀錄：${pbTxt}</p>
        <div class="island-card-actions">
          <button type="button" class="ag-btn primary" data-sm-action="briefing" data-sm-id="${isl.id}">🏁 直接進入賽事簡報</button>
          <button type="button" class="ag-btn" data-sm-action="autopilot" data-sm-id="${isl.id}">🧭 設定自動巡航</button>
          ${disc ? `<button type="button" class="ag-btn" data-sm-action="warp" data-sm-id="${isl.id}">✦ 立即快傳至碼頭</button>` : '<button type="button" class="ag-btn" disabled>🔒 探索此島解鎖快傳</button>'}
        </div>
      </div>
    `;
  }).join('');

  grid.querySelectorAll<HTMLButtonElement>('button[data-sm-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.smId as CircuitId;
      const action = btn.dataset.smAction;
      const isl = SKY_ISLANDS.find((i) => i.id === id);
      if (!isl) return;
      setStarMap(false);
      if (action === 'briefing') {
        selectedWeatherMode = hangarState.getIslandWeather(id);
        autoWetTyreOverride = false;
        if (activeCircuitId !== id) switchCircuit(id);
        enterBriefing('AIRSHIP');
      } else if (action === 'warp') {
        audio.playConfirm();
        airshipWorld.warpNearIsland(id);
        airshipUiTimer = 0;
      } else {
        audio.playConfirm();
        airshipWorld.setAutopilot(id);
        airshipUiTimer = 0;
      }
    });
  });
}

function syncPauseLabels(): void {
  const camVal = document.getElementById('pause-cam-val');
  if (camVal) camVal.textContent = cameraMode === 'CHASE' ? '尾隨 Chase [C]' : '車頂 T-Cam [C]';
  const lineVal = document.getElementById('pause-line-val');
  if (lineVal) lineVal.textContent = racingLineVisible ? '開啟' : '關閉';
  const ghostVal = document.getElementById('pause-ghost-val');
  if (ghostVal) {
    ghostVal.textContent = !ghostVisible ? '關閉' : ghostSource === 'REFERENCE' ? '開 · 官方基準' : '開 · 個人 PB';
  }
}

function updatePauseSelection(idx: number): void {
  const items = pauseUi.querySelectorAll<HTMLButtonElement>('.pause-item');
  pauseFocusIdx = ((idx % items.length) + items.length) % items.length;
  items.forEach((btn, i) => btn.classList.toggle('selected', i === pauseFocusIdx));
}

function setPauseOpen(open: boolean): void {
  if (screenMode !== 'RACING') return;
  pauseOpen = open;
  pauseUi.classList.toggle('hidden', !open);
  clearInputs();
  if (open) {
    syncPauseLabels();
    updatePauseSelection(0);
    audio.playTab();
    gsap.fromTo(
      pauseUi.querySelector('.pause-col'),
      { x: -24, opacity: 0 },
      { x: 0, opacity: 1, duration: 0.22, ease: 'power3.out' }
    );
  } else {
    clearUiFocus();
    audio.playBack();
    lastTime = performance.now();
  }
}

function openSettingsOverlay(tab: 'audio' | 'controls' | 'camera' = 'audio'): void {
  settingsOpen = true;
  setBridgeDrawer(false);
  inputManager.clearAll();
  inputManager.waitingForRebind = null;
  renderSettingsOverlay(tab);
  settingsOverlay.classList.remove('hidden');
  audio.playTab();
  gsap.fromTo(
    settingsOverlay.querySelector('.settings-shell'),
    { scale: 0.96, opacity: 0 },
    { scale: 1, opacity: 1, duration: 0.2, ease: 'power2.out' }
  );
}

function closeSettingsOverlay(): void {
  if (!settingsOpen) return;
  settingsOpen = false;
  inputManager.waitingForRebind = null;
  settingsOverlay.classList.add('hidden');
  clearUiFocus();
  audio.playBack();
  lastTime = performance.now();
}

let activeSettingsTab: 'audio' | 'controls' | 'camera' = 'audio';
function renderSettingsOverlay(tab: 'audio' | 'controls' | 'camera' = activeSettingsTab): void {
  activeSettingsTab = tab;
  document.querySelectorAll<HTMLButtonElement>('.settings-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.setTab === tab);
  });
  $<HTMLElement>('set-panel-audio').classList.toggle('hidden', tab !== 'audio');
  $<HTMLElement>('set-panel-controls').classList.toggle('hidden', tab !== 'controls');
  $<HTMLElement>('set-panel-camera').classList.toggle('hidden', tab !== 'camera');

  // Audio sliders
  const s = audio.settings;
  const setSlider = (id: string, val: number) => {
    const pct = Math.round(val * 100);
    $<HTMLInputElement>(id).value = String(pct);
    $<HTMLElement>(`${id}-val`).textContent = `${pct}%`;
  };
  setSlider('vol-master', s.masterVolume);
  setSlider('vol-engine', s.engineVolume);
  setSlider('vol-ui', s.uiVolume);
  setSlider('vol-bgm', s.bgmVolume);
  $<HTMLButtonElement>('btn-set-mute').textContent = s.muted ? '🔇 全部音效：已靜音' : '🔊 全部音效：開啟';

  // Controls
  syncDeviceHints(inputManager.activeDevice);
  document.querySelectorAll<HTMLButtonElement>('#seg-smart-steer .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', (btn.dataset.smart === 'on') === inputManager.settings.smartSteer);
  });
  document.querySelectorAll<HTMLButtonElement>('#seg-sens .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', Math.abs(Number(btn.dataset.sens) - inputManager.settings.steerSensitivity) < 0.05);
  });
  document.querySelectorAll<HTMLButtonElement>('#seg-pedal .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.pedal === inputManager.settings.pedalStyle);
  });
  document.querySelectorAll<HTMLButtonElement>('#seg-cam .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.cam === inputManager.settings.cameraComfort);
  });
  document.querySelectorAll<HTMLButtonElement>('#seg-cam-mode .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.camMode === cameraMode);
  });

  const list = $<HTMLElement>('rebind-list');
  list.innerHTML = '';
  for (const act of REBINDABLE_ACTIONS) {
    const row = document.createElement('div');
    row.className = 'rebind-row';
    const isListening = inputManager.waitingForRebind === act;
    const label = document.createElement('span');
    label.textContent = ACTION_LABELS[act];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `rebind-btn${isListening ? ' listening' : ''}`;
    btn.textContent = isListening ? '請按鍵...' : inputManager.getPrimaryKeyLabel(act);
    btn.addEventListener('click', () => {
      inputManager.waitingForRebind = act;
      renderSettingsOverlay('controls');
    });
    row.append(label, btn);
    list.appendChild(row);
  }
}

function clearInputs(): void {
  inputManager.clearAll();
  airshipKeys.forward = false;
  airshipKeys.backward = false;
  airshipKeys.left = false;
  airshipKeys.right = false;
}

// --- Photo Mode ---
function setPhotoMode(enabled: boolean): void {
  photoMode = enabled;
  if (screenMode === 'AIRSHIP') {
    if (enabled && telescopeMode) setTelescopeMode(false);
    setBridgeDrawer(false);
    airshipUi.classList.toggle('hidden', enabled);
    photoModeBar.classList.toggle('hidden', !enabled);
  } else {
    photoModeBar.classList.add('hidden');
  }
}

// --- Airship Brass-Aether Spyglass Telescope ---
let telescopeMode = false;
let telescopeFrameInPhoto = true;
let telescopeLockedId: CircuitId | null = null;
let telescopeLockedIsland: IslandWorldInfo | null = null;
let lastZoomTickMs = 0;
const scopePanKeys = { up: false, down: false, left: false, right: false };

function setTelescopeMode(enabled: boolean): void {
  if (enabled && screenMode !== 'AIRSHIP') return;
  if (telescopeMode === enabled) return;
  telescopeMode = enabled;
  scopePanKeys.up = false;
  scopePanKeys.down = false;
  scopePanKeys.left = false;
  scopePanKeys.right = false;

  if (enabled) {
    audio.unlock();
    audio.playTelescopeOpen();
    setBridgeDrawer(false);
    if (starMapOpen) setStarMap(false);
    if (photoMode) {
      photoMode = false;
      photoModeBar.classList.add('hidden');
    }
    airshipKeys.forward = false;
    airshipKeys.backward = false;
    airshipKeys.left = false;
    airshipKeys.right = false;
    airshipWorld.resetTelescopeToForward();
    telescopeLockedId = null;
    telescopeLockedIsland = null;
    airshipUi.classList.add('hidden');
    telescopeUi.classList.remove('hidden');
    gsap.fromTo(
      telescopeUi,
      { opacity: 0, scale: 1.05 },
      { opacity: 1, scale: 1, duration: 0.24, ease: 'power3.out', clearProps: 'transform' }
    );
    updateTelescopeHud();
  } else {
    clearUiFocus();
    audio.playTelescopeClose();
    telescopeLockedId = null;
    telescopeLockedIsland = null;
    telescopeUi.classList.add('hidden');
    if (screenMode === 'AIRSHIP') {
      airshipUi.classList.remove('hidden');
      airshipUiTimer = 0;
    }
  }
}

function adjustTelescopeZoom(delta: number): void {
  if (!telescopeMode) return;
  const prev = airshipWorld.telescopeZoom;
  airshipWorld.telescopeZoom = THREE.MathUtils.clamp(prev + delta, 2.0, 12.0);
  if (Math.abs(airshipWorld.telescopeZoom - prev) > 0.02) {
    const now = performance.now();
    if (now - lastZoomTickMs > 65) {
      lastZoomTickMs = now;
      audio.playZoomTick(airshipWorld.telescopeZoom);
    }
    updateTelescopeHud();
  }
}

function formatBearingTick(degRaw: number): string {
  const d = ((Math.round(degRaw) % 360) + 360) % 360;
  if (d === 0) return 'N';
  if (d === 45) return 'NE';
  if (d === 90) return 'E';
  if (d === 135) return 'SE';
  if (d === 180) return 'S';
  if (d === 225) return 'SW';
  if (d === 270) return 'W';
  if (d === 315) return 'NW';
  return String(d).padStart(3, '0');
}

function updateTelescopeHud(): void {
  const z = airshipWorld.telescopeZoom;
  const zText = `${z.toFixed(1)}×`;
  $<HTMLElement>('scope-zoom-val').textContent = zText;
  $<HTMLElement>('scope-meta-sub').textContent = `MAG: ${zText} OPTICAL`;

  const pct = THREE.MathUtils.clamp(((z - 2) / 10) * 100, 0, 100);
  $<HTMLElement>('scope-zoom-fill').style.height = `${pct}%`;
  $<HTMLElement>('scope-zoom-thumb').style.bottom = `${pct}%`;

  const deg = airshipWorld.getTelescopeBearingDeg();
  const base = Math.round(deg / 15) * 15;
  $<HTMLElement>('scope-bearing-strip').innerHTML = [
    `<span>${formatBearingTick(base - 30)}</span>`,
    `<span>${formatBearingTick(base - 15)}</span>`,
    `<span class="b-center">${formatBearingTick(Math.round(deg))}</span>`,
    `<span>${formatBearingTick(base + 15)}</span>`,
    `<span>${formatBearingTick(base + 30)}</span>`,
  ].join('');

  const hit = airshipWorld.getTelescopeTarget();
  const reticle = $<HTMLElement>('scope-reticle');
  const card = $<HTMLElement>('scope-lock-card');

  if (hit) {
    const isl = hit.island;
    if (telescopeLockedId !== isl.id) {
      telescopeLockedId = isl.id;
      audio.playTargetLock();
    }
    telescopeLockedIsland = isl;
    reticle.classList.add('locked');
    card.classList.remove('hidden');

    const wMode = hangarState.getIslandWeather(isl.id);
    const wLabel = wMode === 'RAIN' ? '🌧️ 暴雨濕地' : wMode === 'DYNAMIC' ? '🌦️ 動態晴轉雨' : '☀️ 黃金晴空';
    const isTarget = airshipWorld.autopilotTarget === isl.id;
    const isDisc = hangarState.discoveredIslands.has(isl.id);

    $<HTMLElement>('scope-lock-name').textContent = isl.name;
    $<HTMLElement>('scope-lock-dist').textContent = `${Math.round(hit.distM)}m`;
    $<HTMLElement>('scope-lock-meta').textContent = `地標：${isl.landmarkName} · ${wLabel}`;
    $<HTMLElement>('scope-lock-rec').textContent = isl.recommendedHint;

    const actBtn = $<HTMLButtonElement>('btn-scope-lock-action');
    if (isTarget && isDisc) {
      actBtn.textContent = '✦ 立即快傳至碼頭 [ENTER]';
    } else if (isTarget) {
      actBtn.textContent = '🧭 自動巡航進行中（按此收鏡）';
    } else {
      actBtn.textContent = '🧭 鎖定自動巡航 [ENTER]';
    }
  } else {
    telescopeLockedId = null;
    telescopeLockedIsland = null;
    reticle.classList.remove('locked');
    card.classList.add('hidden');
  }
}

function triggerScopeTargetAction(): void {
  if (!telescopeMode || !telescopeLockedIsland) return;
  const isl = telescopeLockedIsland;
  const isTarget = airshipWorld.autopilotTarget === isl.id;
  const isDisc = hangarState.discoveredIslands.has(isl.id);
  audio.playConfirm();
  if (isTarget && isDisc) {
    airshipWorld.warpNearIsland(isl.id);
    setTelescopeMode(false);
  } else if (isTarget) {
    setTelescopeMode(false);
  } else {
    airshipWorld.setAutopilot(isl.id);
    updateTelescopeHud();
  }
}

function snapTelescopePostcard(): void {
  audio.playShutter();
  renderer.render(scene, camera);

  // Subtle camera shutter flash
  const flash = document.getElementById('scope-flash');
  if (flash) {
    gsap.fromTo(flash, { opacity: 0.72 }, { opacity: 0, duration: 0.28, ease: 'power2.out' });
  }

  let dataUrl: string;
  if (!telescopeFrameInPhoto) {
    dataUrl = canvas.toDataURL('image/png');
  } else {
    const out = document.createElement('canvas');
    out.width = canvas.width;
    out.height = canvas.height;
    const ctx = out.getContext('2d')!;
    ctx.drawImage(canvas, 0, 0);

    const cx = out.width * 0.5;
    const cy = out.height * 0.5;
    const r = Math.min(out.width, out.height) * 0.455;

    // Circular optical lens vignette
    const grad = ctx.createRadialGradient(cx, cy, r * 0.78, cx, cy, r * 1.24);
    grad.addColorStop(0, 'rgba(6, 10, 18, 0)');
    grad.addColorStop(0.65, 'rgba(5, 9, 16, 0.45)');
    grad.addColorStop(1, 'rgba(3, 5, 11, 0.96)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, out.width, out.height);

    // Fine brass optical ring + ticks
    ctx.strokeStyle = 'rgba(245, 216, 150, 0.72)';
    ctx.lineWidth = Math.max(1.5, out.height * 0.0022);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(245, 216, 150, 0.45)';
    ctx.lineWidth = Math.max(4, out.height * 0.009);
    ctx.setLineDash([2, 12]);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.022, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Delicate center diamond reticle
    const dSize = Math.max(18, out.height * 0.032);
    ctx.strokeStyle = 'rgba(245, 216, 150, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy - dSize);
    ctx.lineTo(cx + dSize, cy);
    ctx.lineTo(cx, cy + dSize);
    ctx.lineTo(cx - dSize, cy);
    ctx.closePath();
    ctx.stroke();

    // Watermark readout
    const fs = Math.max(13, Math.round(out.height * 0.018));
    ctx.font = `800 ${fs}px Inter, sans-serif`;
    ctx.fillStyle = 'rgba(245, 216, 150, 0.9)';
    const deg = Math.round(airshipWorld.getTelescopeBearingDeg());
    const targetSuffix = telescopeLockedIsland ? ` · ${telescopeLockedIsland.name}` : '';
    ctx.fillText(
      `AETHER GP · SPYGLASS ${airshipWorld.telescopeZoom.toFixed(1)}× · ${String(deg).padStart(3, '0')}°${targetSuffix}`,
      out.width * 0.035,
      out.height * 0.955
    );
    dataUrl = out.toDataURL('image/png');
  }

  const link = document.createElement('a');
  link.download = `aether-gp-spyglass-${Date.now()}.png`;
  link.href = dataUrl;
  link.click();
}

// --- Airship HUD Sync ---
function updateAirshipHud(telem: AirshipTelemetry): void {
  $<HTMLElement>('airship-speed').textContent = `⛵ ${telem.speedKnots} KTS`;

  const compass = $<HTMLElement>('airship-compass');
  compass.innerHTML = telem.distances
    .map(({ island, distM, relAngleRad }) => {
      const deg = (relAngleRad * 180) / Math.PI;
      const arrow = Math.abs(deg) < 22 ? '⬆' : deg > 0 ? '↖' : '↗';
      const isTarget = telem.autopilotTarget === island.id;
      const isDisc = hangarState.discoveredIslands.has(island.id);
      const shortName =
        island.id === 'vegas-strip' ? '拉斯維加斯' : island.id === 'sky-coast' ? '碧藍高架' : '浮空峽谷';
      return `<button type="button" class="compass-chip${isTarget ? ' targeted' : ''}${isDisc ? ' discovered' : ''}" data-island-id="${island.id}" title="${isDisc ? '點一下巡航，再點一下快速傳送' : '點擊開啟自動巡航探索此浮空島'}">${arrow} ${shortName} <span class="compass-dist">${Math.round(distM)}m</span>${isDisc ? ' ✓' : ''}</button>`;
    })
    .join('');

  compass.querySelectorAll<HTMLButtonElement>('.compass-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.playTab();
      const id = btn.dataset.islandId as CircuitId;
      if (airshipWorld.autopilotTarget === id && hangarState.discoveredIslands.has(id)) {
        airshipWorld.warpNearIsland(id);
      } else {
        airshipWorld.setAutopilot(id);
      }
      airshipUiTimer = 0;
    });
  });

  const autoBtn = $<HTMLButtonElement>('btn-airship-autopilot');
  if (telem.autopilotTarget) {
    const tName = SKY_ISLANDS.find((i) => i.id === telem.autopilotTarget)?.name ?? '';
    autoBtn.textContent = `🧭 巡航中：${tName.slice(0, 4)}（點此取消）`;
    autoBtn.classList.add('active');
  } else {
    autoBtn.textContent = '🧭 自動巡航：關';
    autoBtn.classList.remove('active');
  }

  const scoutCard = $<HTMLElement>('airship-scout-card');
  if (telem.nearbyIsland) {
    const isl = telem.nearbyIsland;
    const distObj = telem.distances.find((d) => d.island.id === isl.id);
    const distM = Math.round(distObj?.distM ?? 0);
    const wMode = hangarState.getIslandWeather(isl.id);
    const wLabel = wMode === 'RAIN' ? '🌧️ 暴雨濕地' : wMode === 'DYNAMIC' ? '🌦️ 動態（晴轉雨）' : '☀️ 黃金晴空';
    const canDock = telem.dockableIsland?.id === isl.id;
    $<HTMLElement>('scout-eyebrow').textContent = canDock
      ? '⚓ 已停泊於浮空島泊艇碼頭'
      : `📡 遠距氣象雷達（距碼頭 ${distM}m）`;
    $<HTMLElement>('scout-title').textContent = isl.name;
    $<HTMLElement>('scout-meta').textContent = `地標：${isl.landmarkName} · 實時天氣：${wLabel}`;
    $<HTMLElement>('scout-rec').textContent = isl.recommendedHint;
    const dockBtn = $<HTMLButtonElement>('btn-airship-dock');
    dockBtn.disabled = !canDock;
    dockBtn.textContent = canDock ? '⚓ 登陸賽事簡報 [E]' : `再靠近碼頭 ${Math.max(0, distM - 60)}m 即可停泊`;
    scoutCard.classList.remove('hidden');
  } else {
    scoutCard.classList.add('hidden');
  }
}

// --- Single Flagship Car + 3 Saveable Setup Presets ---
let presetSaveFlashTimer = 0;

function syncPresetBarUI(): void {
  const preset = hangarState.getActivePreset();
  const dirty = hangarState.isDirty(equippedSetup);

  $<HTMLElement>('hangar-active-car-sub').textContent = dirty
    ? `${preset.name} · 未儲存`
    : `${preset.name} · ${preset.tag}`;

  document.querySelectorAll<HTMLButtonElement>('.car-slot-btn').forEach((btn) => {
    const idx = Number(btn.dataset.carSlot);
    const p = hangarState.presets[idx];
    const isAct = idx === hangarState.activeSlot;
    btn.classList.toggle('active', isAct);
    if (p) {
      btn.innerHTML = `<span>${p.name}${isAct && dirty ? ' *' : ''}</span><small>${p.tag}</small>`;
    }
  });

  const saveBtn = $<HTMLButtonElement>('btn-preset-save');
  if (presetSaveFlashTimer <= 0) {
    saveBtn.textContent = dirty ? '💾 儲存配置' : '💾 已儲存';
    saveBtn.classList.toggle('dirty', dirty);
  }
  $<HTMLButtonElement>('btn-preset-revert').classList.toggle('hidden', !dirty);
}

function selectPresetSlot(slotIdx: number): void {
  audio.playTab();
  const preset = hangarState.selectPreset(slotIdx);
  equippedSetup = { ...preset.setup };
  hoveredSetup = null;
  presetSaveFlashTimer = 0;
  syncPresetBarUI();
  renderPartList();
  renderImpactBars(equippedSetup, null);
  syncQualifyingGridUI();
}

function saveActivePreset(): void {
  audio.playConfirm();
  hangarState.savePreset(hangarState.activeSlot, equippedSetup);
  const saveBtn = $<HTMLButtonElement>('btn-preset-save');
  saveBtn.textContent = '✓ 已儲存';
  saveBtn.classList.remove('dirty');
  window.clearTimeout(presetSaveFlashTimer);
  presetSaveFlashTimer = window.setTimeout(() => {
    presetSaveFlashTimer = 0;
    syncPresetBarUI();
  }, 1300);
  syncPresetBarUI();
  syncQualifyingGridUI();
}

function revertActivePreset(): void {
  audio.playBack();
  equippedSetup = { ...hangarState.getActivePreset().setup };
  hoveredSetup = null;
  syncPresetBarUI();
  renderPartList();
  renderImpactBars(equippedSetup, null);
}

function computeMetrics(setup: CarSetup) {
  const aero = AERO_PARTS[setup.aeroWing];
  const core = ETHER_PARTS[setup.etherCore];
  const susp = SUSPENSION_PARTS[setup.suspension];
  const tyre = TYRE_SPECS[setup.compound];
  const isRain = selectedWeatherMode === 'RAIN';

  const topSpeedKmh = Math.round((82 + aero.topSpeedDelta + core.topSpeedBonus) * 3.6);
  const tyreGrip = isRain ? tyre.baseGripWet : tyre.baseGripDry;
  const suspGrip = isRain ? susp.rainGripMult : susp.dryGripMult;
  const gripScore = Math.round(
    THREE.MathUtils.clamp((aero.downforce * 0.42 + tyreGrip * 0.38 + suspGrip * 0.2) * 72, 20, 100)
  );
  const accelScore = Math.round(THREE.MathUtils.clamp((core.lowEndAccel * 0.72 + tyreGrip * 0.28) * 68, 25, 100));
  const heatScore = Math.round(THREE.MathUtils.clamp(aero.tyreHeatMult * tyre.heatRate * 56, 20, 100));
  return { topSpeedKmh, gripScore, accelScore, heatScore };
}

function formatDelta(diff: number, unit: string, invertGood = false): string {
  if (diff === 0) return '';
  const good = invertGood ? diff < 0 : diff > 0;
  const cls = good ? 'delta-pos' : 'delta-neg';
  const sign = diff > 0 ? '+' : '';
  return `<span class="${cls}">${sign}${diff}${unit}</span>`;
}

function renderImpactBars(base: CarSetup, preview: CarSetup | null): void {
  const target = preview ?? base;
  const cur = computeMetrics(base);
  const nxt = computeMetrics(target);

  $<HTMLElement>('impact-preview-label').textContent = preview ? '預覽' : '目前';
  $<HTMLElement>('m-speed').innerHTML = `${nxt.topSpeedKmh} km/h${preview ? formatDelta(nxt.topSpeedKmh - cur.topSpeedKmh, '') : ''}`;
  $<HTMLElement>('b-speed').style.width = `${THREE.MathUtils.clamp((nxt.topSpeedKmh - 245) / 0.95, 16, 100)}%`;

  $<HTMLElement>('m-grip').innerHTML = `${nxt.gripScore}%${preview ? formatDelta(nxt.gripScore - cur.gripScore, '%') : ''}`;
  $<HTMLElement>('b-grip').style.width = `${nxt.gripScore}%`;

  $<HTMLElement>('m-accel').innerHTML = `${nxt.accelScore}%${preview ? formatDelta(nxt.accelScore - cur.accelScore, '%') : ''}`;
  $<HTMLElement>('b-accel').style.width = `${nxt.accelScore}%`;

  const heatLabel = nxt.heatScore > 74 ? '偏高' : nxt.heatScore < 48 ? '涼爽' : '適中';
  $<HTMLElement>('m-heat').innerHTML = `${heatLabel}${preview ? formatDelta(nxt.heatScore - cur.heatScore, '%', true) : ''}`;
  $<HTMLElement>('b-heat').style.width = `${nxt.heatScore}%`;
}

const PART_CHIPS: Record<string, Array<{ text: string; kind: 'pos' | 'neg' }>> = {
  'low-drag': [{ text: '▲ 極速 +', kind: 'pos' }, { text: '▼ 彎道 -', kind: 'neg' }],
  balanced: [{ text: '▲ 全能均衡', kind: 'pos' }],
  'high-df': [{ text: '▲ 抓地 ++', kind: 'pos' }, { text: '▼ 極速 -', kind: 'neg' }],
  sprint: [{ text: '▲ 出彎加速', kind: 'pos' }, { text: '▼ 尾速 -', kind: 'neg' }],
  hybrid: [{ text: '▲ 回電 +30%', kind: 'pos' }],
  overdrive: [{ text: '▲ 高速尾速', kind: 'pos' }, { text: '▼ 起步 -', kind: 'neg' }],
  soft: [{ text: '▲ 雨戰／保胎', kind: 'pos' }, { text: '▼ 轉向柔', kind: 'neg' }],
  track: [{ text: '▲ 乾濕兼顧', kind: 'pos' }],
  stiff: [{ text: '▲ 入彎銳利', kind: 'pos' }, { text: '▼ 雨地滑', kind: 'neg' }],
  SOFT: [{ text: '▲ 乾地最強', kind: 'pos' }, { text: '▼ 磨損快', kind: 'neg' }],
  MEDIUM: [{ text: '▲ 速度耐久', kind: 'pos' }],
  HARD: [{ text: '▲ 極度耐用', kind: 'pos' }, { text: '▼ 抓地低', kind: 'neg' }],
  INTER: [{ text: '▲ 暴雨專用', kind: 'pos' }, { text: '▼ 乾地慢', kind: 'neg' }],
};

function renderPartList(): void {
  const listEl = $<HTMLElement>('part-list');
  listEl.innerHTML = '';

  const makeCard = (opts: {
    id: string;
    name: string;
    tag: string;
    swatch?: string;
    equipped: boolean;
    onPreview: () => void;
    onSelect: () => void;
  }) => {
    const chips = (PART_CHIPS[opts.id] ?? [])
      .map((c) => `<span class="part-chip ${c.kind}">${c.text}</span>`)
      .join('');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `part-card${opts.equipped ? ' equipped' : ''}`;
    btn.innerHTML = `
      <div class="part-card-top">
        <span class="part-name">${opts.swatch ? `<span class="swatch" style="background:${opts.swatch}"></span>` : ''}${opts.name}</span>
        <span class="part-tag">${opts.equipped ? '已裝備' : opts.tag}</span>
      </div>
      <div class="part-chips">${chips}</div>
    `;
    btn.addEventListener('mouseenter', opts.onPreview);
    btn.addEventListener('mouseleave', () => {
      hoveredSetup = null;
      renderImpactBars(equippedSetup, null);
    });
    btn.addEventListener('click', () => {
      audio.playConfirm();
      opts.onSelect();
      syncPresetBarUI();
    });
    listEl.appendChild(btn);
  };

  if (activeSlot === 'aeroWing') {
    for (const id of ['low-drag', 'balanced', 'high-df'] as AeroWingId[]) {
      const p = AERO_PARTS[id];
      makeCard({
        id,
        name: p.name,
        tag: p.tag,
        equipped: equippedSetup.aeroWing === id,
        onPreview: () => {
          hoveredSetup = { ...equippedSetup, aeroWing: id };
          renderImpactBars(equippedSetup, hoveredSetup);
        },
        onSelect: () => {
          equippedSetup = { ...equippedSetup, aeroWing: id };
          hoveredSetup = null;
          renderPartList();
          renderImpactBars(equippedSetup, null);
        },
      });
    }
  } else if (activeSlot === 'etherCore') {
    for (const id of ['sprint', 'hybrid', 'overdrive'] as EtherCoreId[]) {
      const p = ETHER_PARTS[id];
      const hexStr = `#${p.coreColorHex.toString(16).padStart(6, '0')}`;
      makeCard({
        id,
        name: p.name,
        tag: p.tag,
        swatch: hexStr,
        equipped: equippedSetup.etherCore === id,
        onPreview: () => {
          hoveredSetup = { ...equippedSetup, etherCore: id };
          renderImpactBars(equippedSetup, hoveredSetup);
        },
        onSelect: () => {
          equippedSetup = { ...equippedSetup, etherCore: id };
          hoveredSetup = null;
          renderPartList();
          renderImpactBars(equippedSetup, null);
        },
      });
    }
  } else if (activeSlot === 'suspension') {
    for (const id of ['soft', 'track', 'stiff'] as SuspensionId[]) {
      const p = SUSPENSION_PARTS[id];
      makeCard({
        id,
        name: p.name,
        tag: p.tag,
        equipped: equippedSetup.suspension === id,
        onPreview: () => {
          hoveredSetup = { ...equippedSetup, suspension: id };
          renderImpactBars(equippedSetup, hoveredSetup);
        },
        onSelect: () => {
          equippedSetup = { ...equippedSetup, suspension: id };
          hoveredSetup = null;
          renderPartList();
          renderImpactBars(equippedSetup, null);
        },
      });
    }
  } else {
    for (const id of ['SOFT', 'MEDIUM', 'HARD', 'INTER'] as TyreCompound[]) {
      const p = TYRE_SPECS[id];
      makeCard({
        id,
        name: p.zhName,
        tag: p.label,
        swatch: p.color,
        equipped: equippedSetup.compound === id,
        onPreview: () => {
          hoveredSetup = { ...equippedSetup, compound: id };
          renderImpactBars(equippedSetup, hoveredSetup);
        },
        onSelect: () => {
          equippedSetup = { ...equippedSetup, compound: id };
          hoveredSetup = null;
          renderPartList();
          renderImpactBars(equippedSetup, null);
        },
      });
    }
  }
}

// --- Title Menu Selection & Event Wiring ---
function updateTitleSelection(idx: number): void {
  const items = titleUi.querySelectorAll<HTMLButtonElement>('.title-item');
  titleFocusIdx = ((idx % items.length) + items.length) % items.length;
  items.forEach((btn, i) => btn.classList.toggle('selected', i === titleFocusIdx));
}

function triggerTitleItem(idx: number): void {
  audio.unlock();
  if (idx === 0) {
    audio.playConfirm();
    enterAirship(true);
  } else if (idx === 1) {
    audio.playConfirm();
    enterBriefing('TITLE');
  } else {
    openSettingsOverlay('audio');
  }
}

splashUi.addEventListener('click', () => {
  if (screenMode !== 'SPLASH') return;
  audio.unlock();
  audio.playConfirm();
  enterTitle(true);
});

titleUi.querySelectorAll<HTMLButtonElement>('.title-item').forEach((btn) => {
  const idx = Number(btn.dataset.titleIdx);
  btn.addEventListener('mouseenter', () => updateTitleSelection(idx));
  btn.addEventListener('click', () => triggerTitleItem(idx));
});

// --- Airship Hub Listeners ---
$<HTMLButtonElement>('btn-airship-home').addEventListener('click', () => {
  audio.playBack();
  enterTitle(true);
});
$<HTMLButtonElement>('btn-airship-scope').addEventListener('click', () => setTelescopeMode(true));
$<HTMLButtonElement>('btn-bridge-toggle').addEventListener('click', () => setBridgeDrawer(!bridgeDrawerOpen));
$<HTMLButtonElement>('btn-bridge-hangar').addEventListener('click', () => enterPaddock());
$<HTMLButtonElement>('btn-bridge-training').addEventListener('click', () => enterTraining('AIRSHIP'));
$<HTMLButtonElement>('btn-bridge-starmap').addEventListener('click', () => setStarMap(true));
$<HTMLButtonElement>('btn-bridge-scope').addEventListener('click', () => setTelescopeMode(true));
$<HTMLButtonElement>('btn-bridge-photo').addEventListener('click', () => {
  audio.playConfirm();
  setPhotoMode(true);
});
$<HTMLButtonElement>('btn-scope-zoom-in').addEventListener('click', () => adjustTelescopeZoom(1.5));
$<HTMLButtonElement>('btn-scope-zoom-out').addEventListener('click', () => adjustTelescopeZoom(-1.5));
$<HTMLButtonElement>('btn-scope-lock-action').addEventListener('click', triggerScopeTargetAction);
$<HTMLButtonElement>('btn-scope-snap').addEventListener('click', snapTelescopePostcard);
$<HTMLButtonElement>('btn-scope-frame').addEventListener('click', (e) => {
  audio.playTab();
  telescopeFrameInPhoto = !telescopeFrameInPhoto;
  (e.currentTarget as HTMLButtonElement).textContent = telescopeFrameInPhoto ? '光學框：開' : '光學框：關（純淨）';
});
$<HTMLButtonElement>('btn-scope-exit').addEventListener('click', () => setTelescopeMode(false));
$<HTMLButtonElement>('btn-bridge-settings').addEventListener('click', () => openSettingsOverlay('audio'));
$<HTMLButtonElement>('btn-starmap-close').addEventListener('click', () => {
  audio.playBack();
  setStarMap(false);
});
$<HTMLButtonElement>('btn-photo-exit').addEventListener('click', () => {
  audio.playBack();
  setPhotoMode(false);
});
$<HTMLButtonElement>('btn-photo-snap').addEventListener('click', () => {
  audio.playConfirm();
  renderer.render(scene, camera);
  const link = document.createElement('a');
  link.download = `aether-gp-sky-postcard-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
});
$<HTMLButtonElement>('btn-airship-autopilot').addEventListener('click', () => {
  audio.playTab();
  if (airshipWorld.autopilotTarget) {
    airshipWorld.setAutopilot(null);
  } else {
    const nextIsl =
      SKY_ISLANDS.find((i) => !hangarState.discoveredIslands.has(i.id)) ??
      SKY_ISLANDS.find((i) => i.id !== activeCircuitId) ??
      SKY_ISLANDS[0];
    airshipWorld.setAutopilot(nextIsl.id);
  }
  airshipUiTimer = 0;
});
$<HTMLButtonElement>('btn-airship-dock').addEventListener('click', () => {
  if (lastAirshipTelem?.dockableIsland) {
    dockAtIsland(lastAirshipTelem.dockableIsland);
  }
});
$<HTMLButtonElement>('btn-arrival-go-deck').addEventListener('click', () => enterAirship());

// --- Hangar Listeners ---
$<HTMLButtonElement>('btn-paddock-airship').addEventListener('click', () => {
  audio.playBack();
  enterAirship();
});
$<HTMLButtonElement>('btn-paddock-briefing').addEventListener('click', () => {
  audio.playConfirm();
  enterBriefing('PADDOCK');
});
document.querySelectorAll<HTMLButtonElement>('.car-slot-btn').forEach((btn) => {
  btn.addEventListener('click', () => selectPresetSlot(Number(btn.dataset.carSlot)));
});
$<HTMLButtonElement>('btn-preset-save').addEventListener('click', saveActivePreset);
$<HTMLButtonElement>('btn-preset-revert').addEventListener('click', revertActivePreset);
document.querySelectorAll<HTMLButtonElement>('.part-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    audio.playTab();
    activeSlot = tab.dataset.slot as PartSlot;
    document.querySelectorAll<HTMLButtonElement>('.part-tab').forEach((t) => {
      const isAct = t === tab;
      t.classList.toggle('active', isAct);
      t.setAttribute('aria-selected', String(isAct));
    });
    renderPartList();
  });
});
document.querySelectorAll<HTMLButtonElement>('.cam-preset-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.playTab();
    hangarCamPreset = btn.dataset.hangarCam as HangarCamPreset;
    document.querySelectorAll<HTMLButtonElement>('.cam-preset-btn').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
  });
});

// --- Pre-Race Briefing Listeners ---
$<HTMLButtonElement>('btn-briefing-back').addEventListener('click', () => {
  audio.playBack();
  if (briefingReturnTo === 'TITLE') enterTitle();
  else if (briefingReturnTo === 'PADDOCK') enterPaddock();
  else enterAirship();
});
const CIRCUIT_ORDER: CircuitId[] = ['vegas-strip', 'sky-coast', 'aether-canyon'];
$<HTMLButtonElement>('btn-briefing-prev').addEventListener('click', () => {
  audio.playTab();
  const idx = (CIRCUIT_ORDER.indexOf(activeCircuitId) - 1 + CIRCUIT_ORDER.length) % CIRCUIT_ORDER.length;
  switchCircuit(CIRCUIT_ORDER[idx]);
});
$<HTMLButtonElement>('btn-briefing-next').addEventListener('click', () => {
  audio.playTab();
  const idx = (CIRCUIT_ORDER.indexOf(activeCircuitId) + 1) % CIRCUIT_ORDER.length;
  switchCircuit(CIRCUIT_ORDER[idx]);
});
document.querySelectorAll<HTMLButtonElement>('#briefing-weather-seg .brief-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.playTab();
    selectedWeatherMode = btn.dataset.briefWeather as WeatherMode;
    autoWetTyreOverride = false;
    syncBriefingUI();
  });
});
$<HTMLButtonElement>('btn-briefing-keep-dry').addEventListener('click', () => {
  audio.playTab();
  autoWetTyreOverride = !autoWetTyreOverride;
  syncBriefingUI();
});
document.querySelectorAll<HTMLButtonElement>('#briefing-mode-seg .brief-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.playTab();
    activeSessionMode = btn.dataset.briefMode as SessionMode;
    syncBriefingUI();
  });
});
$<HTMLButtonElement>('btn-briefing-ghost').addEventListener('click', () => {
  audio.playTab();
  ghostSource = ghostSource === 'REFERENCE' ? 'PB' : 'REFERENCE';
  syncActiveGhost();
});
$<HTMLButtonElement>('btn-briefing-hangar').addEventListener('click', () => enterPaddock());
$<HTMLButtonElement>('btn-briefing-training').addEventListener('click', () => enterTraining('BRIEFING'));
$<HTMLButtonElement>('btn-briefing-launch').addEventListener('click', () => launchToTrack(activeSessionMode));

// --- Racing HUD, MFD, Pause & Results Listeners ---
function showMfd(): void {
  mfdPanel.classList.remove('hidden');
  mfdHideTimer = 3.8;
}

$<HTMLButtonElement>('btn-hud-pause').addEventListener('click', () => setPauseOpen(true));
$<HTMLButtonElement>('btn-box').addEventListener('click', () => {
  engine.togglePitCall();
  showMfd();
});
$<HTMLButtonElement>('hud-drs').addEventListener('click', (e) => {
  (e.currentTarget as HTMLButtonElement).blur();
  if (engine.telemetry.drsAvailable) engine.telemetry.drsActive = !engine.telemetry.drsActive;
});
$<HTMLButtonElement>('hud-cruise').addEventListener('click', (e) => {
  (e.currentTarget as HTMLButtonElement).blur();
  engine.toggleCruise();
});
$<HTMLButtonElement>('hud-ers-btn').addEventListener('click', (e) => {
  (e.currentTarget as HTMLButtonElement).blur();
  engine.cycleErsMode();
});
$<HTMLButtonElement>('hud-mfd-btn').addEventListener('click', (e) => {
  (e.currentTarget as HTMLButtonElement).blur();
  if (mfdPanel.classList.contains('hidden')) showMfd();
  else mfdPanel.classList.add('hidden');
});
for (const comp of ['SOFT', 'MEDIUM', 'HARD', 'INTER'] as TyreCompound[]) {
  $<HTMLButtonElement>(`btn-pit-${comp.toLowerCase()}`).addEventListener('click', () => {
    engine.setNextPitCompound(comp);
    showMfd();
  });
}

function triggerPauseItem(idx: number): void {
  switch (idx) {
    case 0:
      setPauseOpen(false);
      break;
    case 1:
      setPauseOpen(false);
      launchToTrack(activeSessionMode);
      break;
    case 2:
      audio.playTab();
      cameraMode = cameraMode === 'CHASE' ? 'TCAM' : 'CHASE';
      syncPauseLabels();
      break;
    case 3:
      audio.playTab();
      racingLineVisible = !racingLineVisible;
      circuit.setRacingLineVisible(racingLineVisible);
      syncPauseLabels();
      break;
    case 4:
      audio.playTab();
      if (!ghostVisible) {
        ghostVisible = true;
        ghostSource = 'REFERENCE';
      } else if (ghostSource === 'REFERENCE') {
        ghostSource = 'PB';
      } else {
        ghostVisible = false;
        ghostSystem.mesh.visible = false;
      }
      syncActiveGhost();
      break;
    case 5:
      openSettingsOverlay('audio');
      break;
    case 6:
      pauseOpen = false;
      pauseUi.classList.add('hidden');
      enterPaddock();
      break;
    case 7:
      pauseOpen = false;
      pauseUi.classList.add('hidden');
      enterAirship();
      break;
  }
}

pauseUi.querySelectorAll<HTMLButtonElement>('.pause-item').forEach((btn) => {
  const idx = Number(btn.dataset.pauseIdx);
  btn.addEventListener('mouseenter', () => updatePauseSelection(idx));
  btn.addEventListener('click', () => triggerPauseItem(idx));
});

$<HTMLButtonElement>('btn-res-again').addEventListener('click', () => launchToTrack(activeSessionMode));
$<HTMLButtonElement>('btn-res-hangar').addEventListener('click', () => enterPaddock());
$<HTMLButtonElement>('btn-res-airship').addEventListener('click', () => enterAirship());

// --- Unified Settings Listeners ---
$<HTMLButtonElement>('btn-settings-close').addEventListener('click', closeSettingsOverlay);
$<HTMLButtonElement>('btn-settings-done').addEventListener('click', closeSettingsOverlay);
document.querySelectorAll<HTMLButtonElement>('.settings-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    audio.playTab();
    renderSettingsOverlay(tab.dataset.setTab as 'audio' | 'controls' | 'camera');
  });
});

const bindSlider = (id: string, key: 'masterVolume' | 'engineVolume' | 'uiVolume' | 'bgmVolume') => {
  $<HTMLInputElement>(id).addEventListener('input', (e) => {
    audio.unlock();
    const val = Number((e.currentTarget as HTMLInputElement).value) / 100;
    audio.setVolume(key, val);
    $<HTMLElement>(`${id}-val`).textContent = `${Math.round(val * 100)}%`;
    $<HTMLButtonElement>('btn-set-mute').textContent = audio.muted ? '🔇 全部音效：已靜音' : '🔊 全部音效：開啟';
  });
};
bindSlider('vol-master', 'masterVolume');
bindSlider('vol-engine', 'engineVolume');
bindSlider('vol-ui', 'uiVolume');
bindSlider('vol-bgm', 'bgmVolume');

$<HTMLButtonElement>('btn-set-mute').addEventListener('click', () => {
  audio.unlock();
  audio.muted = !audio.muted;
  renderSettingsOverlay('audio');
});
$<HTMLButtonElement>('btn-set-test-sfx').addEventListener('click', () => {
  audio.unlock();
  audio.playConfirm();
});

document.querySelectorAll<HTMLButtonElement>('#seg-smart-steer .seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.playTab();
    inputManager.setSmartSteer(btn.dataset.smart === 'on');
    renderSettingsOverlay('controls');
  });
});
document.querySelectorAll<HTMLButtonElement>('#seg-sens .seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.playTab();
    inputManager.setSteerSensitivity(Number(btn.dataset.sens));
    renderSettingsOverlay('controls');
  });
});
document.querySelectorAll<HTMLButtonElement>('#seg-pedal .seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.playTab();
    inputManager.setPedalStyle(btn.dataset.pedal as PedalStyle);
    renderSettingsOverlay('controls');
  });
});
document.querySelectorAll<HTMLButtonElement>('#seg-cam .seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.playTab();
    inputManager.setCameraComfort(btn.dataset.cam as CameraComfort);
    renderSettingsOverlay('camera');
  });
});
document.querySelectorAll<HTMLButtonElement>('#seg-cam-mode .seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.playTab();
    cameraMode = btn.dataset.camMode as RacingCamMode;
    renderSettingsOverlay('camera');
    syncPauseLabels();
  });
});
$<HTMLButtonElement>('btn-ctrl-reset').addEventListener('click', () => {
  audio.playBack();
  inputManager.waitingForRebind = null;
  inputManager.resetDefaults();
  audio.resetSettings();
  cameraMode = 'CHASE';
  renderSettingsOverlay(activeSettingsTab);
});

function syncDeviceHints(dev: InputDevice): void {
  const badge = document.getElementById('ctrl-device-badge');
  if (badge) badge.textContent = dev === 'GAMEPAD' ? '🎮 PC 手掣模式' : '⌨️ 鍵盤模式';
}

// --- Unified Keyboard Screen-Stack & Airship/Hangar Drag Controls ---
const airshipKeys = { forward: false, backward: false, left: false, right: false };

let canvasDragging = false;
let dragLastX = 0;
let dragLastY = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (screenMode !== 'AIRSHIP' && screenMode !== 'PADDOCK') return;
  canvasDragging = true;
  dragLastX = e.clientX;
  dragLastY = e.clientY;
});
window.addEventListener('pointermove', (e) => {
  if (!canvasDragging) return;
  const dx = e.clientX - dragLastX;
  const dy = e.clientY - dragLastY;
  dragLastX = e.clientX;
  dragLastY = e.clientY;
  if (screenMode === 'AIRSHIP') {
    if (telescopeMode) {
      // Optical anti-jitter sensitivity: finer aim at high zoom!
      const sens = 0.0046 / Math.sqrt(airshipWorld.telescopeZoom * 0.75);
      airshipWorld.telescopeYaw -= dx * sens;
      airshipWorld.telescopePitch = THREE.MathUtils.clamp(airshipWorld.telescopePitch - dy * sens, -0.55, 0.48);
    } else {
      airshipWorld.camYawOffset -= dx * 0.0065;
      airshipWorld.camPitchOffset = THREE.MathUtils.clamp(airshipWorld.camPitchOffset + dy * 0.0045, 0.06, 0.85);
    }
  } else if (screenMode === 'PADDOCK') {
    if (hangarCamPreset !== 'orbit') {
      hangarCamPreset = 'orbit';
      document.querySelectorAll<HTMLButtonElement>('.cam-preset-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.hangarCam === 'orbit');
      });
    }
    hangarOrbitAngle -= dx * 0.008;
    hangarOrbitPitch = THREE.MathUtils.clamp(hangarOrbitPitch + dy * 0.004, 0.1, 0.65);
  }
});
window.addEventListener('pointerup', () => {
  canvasDragging = false;
});
window.addEventListener(
  'wheel',
  (e) => {
    if (screenMode !== 'AIRSHIP' || !telescopeMode) return;
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.9 : -0.9;
    adjustTelescopeZoom(step);
  },
  { passive: false }
);

inputManager.setCallbacks({
  onDiscreteAction: (action: ActionId) => {
    if (screenMode !== 'RACING' || pauseOpen || settingsOpen) return;
    switch (action) {
      case 'cruise':
        engine.toggleCruise();
        break;
      case 'ers':
        engine.cycleErsMode();
        break;
      case 'pit':
        engine.togglePitCall();
        showMfd();
        break;
      case 'camera':
        cameraMode = cameraMode === 'CHASE' ? 'TCAM' : 'CHASE';
        break;
      case 'restart':
        launchToTrack(activeSessionMode);
        break;
    }
  },
  onDeviceChange: (dev: InputDevice) => syncDeviceHints(dev),
  onRebindComplete: () => renderSettingsOverlay('controls'),
});

let lastOverlayEscMs = 0;

window.addEventListener('keydown', (e) => {
  // 0. Rebind capture takes absolute priority
  if (inputManager.waitingForRebind) {
    inputManager.handleKeyDown(e, false);
    return;
  }

  // 1. Splash Screen: ANY key unlocks audio and enters Title seamlessly
  if (screenMode === 'SPLASH') {
    if (!e.repeat) {
      audio.unlock();
      audio.playConfirm();
      enterTitle(true);
    }
    return;
  }

  // 2. Global Settings Overlay
  if (settingsOpen) {
    if (e.code === 'Escape' && !e.repeat) {
      e.preventDefault();
      lastOverlayEscMs = performance.now();
      closeSettingsOverlay();
    }
    return;
  }

  // 3. Star Map Modal
  if (starMapOpen) {
    if ((e.code === 'Escape' || e.code === 'KeyM') && !e.repeat) {
      e.preventDefault();
      if (e.code === 'Escape') lastOverlayEscMs = performance.now();
      audio.playBack();
      setStarMap(false);
    }
    return;
  }

  // 4. Training Lab
  if (screenMode === 'TRAINING') {
    trainingLab.handleKeyDown(e);
    return;
  }

  // 5. Title Menu keyboard navigation
  if (screenMode === 'TITLE') {
    if (e.repeat) return;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      audio.playHover();
      updateTitleSelection(titleFocusIdx + 1);
    } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      audio.playHover();
      updateTitleSelection(titleFocusIdx - 1);
    } else if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      triggerTitleItem(titleFocusIdx);
    }
    return;
  }

  // 6. Airship Deck Hub & Brass-Aether Spyglass Telescope
  if (screenMode === 'AIRSHIP') {
    const keyLower = (e.key || '').toLowerCase();
    const isZ = e.code === 'KeyZ' || keyLower === 'z';
    const isM = e.code === 'KeyM' || keyLower === 'm';
    const isE = e.code === 'KeyE' || keyLower === 'e';
    const isP = e.code === 'KeyP' || keyLower === 'p';

    if (telescopeMode) {
      if ((e.code === 'Escape' || isZ) && !e.repeat) {
        e.preventDefault();
        if (e.code === 'Escape') lastOverlayEscMs = performance.now();
        setTelescopeMode(false);
        return;
      }
      if ((e.code === 'Enter' || isE) && !e.repeat) {
        e.preventDefault();
        triggerScopeTargetAction();
        return;
      }
      if (isP && !e.repeat) {
        e.preventDefault();
        snapTelescopePostcard();
        return;
      }
      if (e.code === 'Equal' || e.code === 'NumpadAdd') {
        e.preventDefault();
        adjustTelescopeZoom(1.0);
        return;
      }
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        adjustTelescopeZoom(-1.0);
        return;
      }
      if (e.code === 'KeyW' || e.code === 'ArrowUp') scopePanKeys.up = true;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') scopePanKeys.down = true;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') scopePanKeys.left = true;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') scopePanKeys.right = true;
      return;
    }

    if (e.code === 'Escape' && !e.repeat) {
      e.preventDefault();
      if (performance.now() - lastOverlayEscMs < 320) return;
      if (photoMode) {
        lastOverlayEscMs = performance.now();
        audio.playBack();
        setPhotoMode(false);
      } else if (bridgeDrawerOpen) {
        lastOverlayEscMs = performance.now();
        audio.playBack();
        setBridgeDrawer(false);
      } else {
        setBridgeDrawer(true);
      }
      return;
    }
    if (isZ && !e.repeat && !photoMode) {
      e.preventDefault();
      setTelescopeMode(true);
      return;
    }
    if (e.code === 'Tab' && !e.repeat && !photoMode) {
      e.preventDefault();
      setBridgeDrawer(!bridgeDrawerOpen);
      return;
    }
    if (isM && !e.repeat && !photoMode) {
      e.preventDefault();
      setStarMap(true);
      return;
    }
    if (isE && !e.repeat && lastAirshipTelem?.dockableIsland) {
      dockAtIsland(lastAirshipTelem.dockableIsland);
      return;
    }
    if (!photoMode) {
      if (e.code === 'KeyW' || e.code === 'ArrowUp') airshipKeys.forward = true;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') airshipKeys.backward = true;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') airshipKeys.left = true;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') airshipKeys.right = true;
    }
    return;
  }

  // 7. Hangar
  if (screenMode === 'PADDOCK') {
    if (e.code === 'Escape' && !e.repeat) {
      e.preventDefault();
      audio.playBack();
      enterAirship();
    }
    return;
  }

  // 8. Pre-Race Briefing
  if (screenMode === 'BRIEFING') {
    if (e.repeat) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      audio.playBack();
      if (briefingReturnTo === 'TITLE') enterTitle();
      else if (briefingReturnTo === 'PADDOCK') enterPaddock();
      else enterAirship();
    } else if (e.code === 'Enter') {
      e.preventDefault();
      launchToTrack(activeSessionMode);
    }
    return;
  }

  // 9. Post-Race Results
  if (screenMode === 'RESULTS') {
    if (e.repeat) return;
    if (e.code === 'Enter') {
      e.preventDefault();
      launchToTrack(activeSessionMode);
    } else if (e.code === 'Escape') {
      e.preventDefault();
      audio.playBack();
      enterAirship();
    }
    return;
  }

  // 10. Racing & Pause Overlay
  if (screenMode === 'RACING') {
    audio.unlock();
    if (pauseOpen) {
      if (e.repeat) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        setPauseOpen(false);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        audio.playHover();
        updatePauseSelection(pauseFocusIdx + 1);
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        audio.playHover();
        updatePauseSelection(pauseFocusIdx - 1);
      } else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        triggerPauseItem(pauseFocusIdx);
      }
      return;
    }

    if (e.code === 'Escape' && !e.repeat) {
      e.preventDefault();
      setPauseOpen(true);
      return;
    }
    if (e.code === 'Tab') {
      e.preventDefault();
      if (mfdPanel.classList.contains('hidden')) showMfd();
      else mfdPanel.classList.add('hidden');
      return;
    }
    if (e.code === 'Digit1') {
      engine.setNextPitCompound('SOFT');
      showMfd();
      return;
    }
    if (e.code === 'Digit2') {
      engine.setNextPitCompound('MEDIUM');
      showMfd();
      return;
    }
    if (e.code === 'Digit3') {
      engine.setNextPitCompound('HARD');
      showMfd();
      return;
    }
    if (e.code === 'Digit4') {
      engine.setNextPitCompound('INTER');
      showMfd();
      return;
    }

    inputManager.handleKeyDown(e, true);
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'KeyW' || e.code === 'ArrowUp') { airshipKeys.forward = false; scopePanKeys.up = false; }
  if (e.code === 'KeyS' || e.code === 'ArrowDown') { airshipKeys.backward = false; scopePanKeys.down = false; }
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') { airshipKeys.left = false; scopePanKeys.left = false; }
  if (e.code === 'KeyD' || e.code === 'ArrowRight') { airshipKeys.right = false; scopePanKeys.right = false; }
  inputManager.handleKeyUp(e);
});

window.addEventListener('blur', clearInputs);

// --- Racing Minimap & Broadcast HUD Sync ---
function drawMinimap(): void {
  const w = minimapCanvas.width;
  const h = minimapCanvas.height;
  minimapCtx.clearRect(0, 0, w, h);

  const pad = 14;
  const scale = Math.min(
    (w - pad * 2) / Math.max(1, trackBounds.maxX - trackBounds.minX),
    (h - pad * 2) / Math.max(1, trackBounds.maxZ - trackBounds.minZ)
  );
  const ox = (w - (trackBounds.maxX - trackBounds.minX) * scale) * 0.5;
  const oz = (h - (trackBounds.maxZ - trackBounds.minZ) * scale) * 0.5;
  const toMap = (x: number, z: number): [number, number] => [
    ox + (x - trackBounds.minX) * scale,
    oz + (z - trackBounds.minZ) * scale,
  ];

  minimapCtx.beginPath();
  for (let i = 0; i < circuit.samples.length; i += 4) {
    const [mx, my] = toMap(circuit.samples[i].point.x, circuit.samples[i].point.z);
    if (i === 0) minimapCtx.moveTo(mx, my);
    else minimapCtx.lineTo(mx, my);
  }
  minimapCtx.closePath();
  minimapCtx.strokeStyle = 'rgba(245, 216, 150, 0.36)';
  minimapCtx.lineWidth = 4;
  minimapCtx.stroke();

  minimapCtx.beginPath();
  let started = false;
  for (let i = 0; i < circuit.samples.length; i += 2) {
    if (circuit.isInDrsZone(i / circuit.samples.length)) {
      const [mx, my] = toMap(circuit.samples[i].point.x, circuit.samples[i].point.z);
      if (!started) {
        minimapCtx.moveTo(mx, my);
        started = true;
      } else {
        minimapCtx.lineTo(mx, my);
      }
    }
  }
  minimapCtx.strokeStyle = '#38bdf8';
  minimapCtx.lineWidth = 3;
  minimapCtx.stroke();

  for (const r of engine.rivals) {
    const [rx, ry] = toMap(r.position.x, r.position.z);
    minimapCtx.fillStyle = r.color;
    minimapCtx.beginPath();
    minimapCtx.arc(rx, ry, 3, 0, Math.PI * 2);
    minimapCtx.fill();
  }

  const [px, py] = toMap(engine.position.x, engine.position.z);
  minimapCtx.fillStyle = '#fef08a';
  minimapCtx.strokeStyle = '#070d18';
  minimapCtx.lineWidth = 1.5;
  minimapCtx.beginPath();
  minimapCtx.arc(px, py, 4.6, 0, Math.PI * 2);
  minimapCtx.fill();
  minimapCtx.stroke();
}

function tempToColor(temp: number, minOpt: number, maxOpt: number): string {
  if (temp < minOpt - 4) return '#38bdf8';
  if (temp <= maxOpt) return '#22c55e';
  if (temp <= maxOpt + 12) return '#f59e0b';
  return '#ef4444';
}

const RPM_ARC_LEN = 232;
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const RADAR_IDS = ['rad-fl', 'rad-fr', 'rad-l', 'rad-r', 'rad-rl', 'rad-rr'] as const;

let prevStartLights = 0;
let prevGear = 1;
let prevDrsActive = false;
let prevApexFlash = 0;
let prevContactFlash = 0;
let prevLapNum = 1;
let currentSectorIdx = 0;
let sectorStartTime = 0;
let hasCrossedStartLine = false;
let lapStartOffset = 0;
let lastKerbBumpMs = 0;
const bestSectors: [number | null, number | null, number | null] = [null, null, null];
const sectorClasses: [string, string, string] = ['active', '', ''];

function syncSectorPips(): void {
  for (let i = 0; i < 3; i++) {
    const pip = document.getElementById(`sec-${i + 1}`);
    if (pip) pip.className = sectorClasses[i] ? `sec-pip ${sectorClasses[i]}` : 'sec-pip';
  }
}

function resetRaceFeedbackState(): void {
  prevStartLights = 0;
  prevGear = 1;
  prevDrsActive = false;
  prevApexFlash = 0;
  prevContactFlash = 0;
  prevLapNum = 1;
  currentSectorIdx = 0;
  sectorStartTime = 0;
  hasCrossedStartLine = false;
  lapStartOffset = 0;
  lastKerbBumpMs = 0;
  bestSectors[0] = null;
  bestSectors[1] = null;
  bestSectors[2] = null;
  sectorClasses[0] = 'active';
  sectorClasses[1] = '';
  sectorClasses[2] = '';
  syncSectorPips();
  document.getElementById('hud-delta-bar')?.classList.add('hidden');
  document.getElementById('hud-proximity-radar')?.classList.remove('visible');
  const sl = document.getElementById('hud-speedlines');
  if (sl) sl.style.opacity = '0';
}

function updateRacingHud(dt: number): void {
  const t = engine.telemetry;
  const isPractice = t.sessionMode === 'PRACTICE';
  const simActive = !pauseOpen && !settingsOpen;
  $<HTMLElement>('hud-pos').textContent = isPractice ? 'PRAC' : `P${t.position}`;
  $<HTMLElement>('hud-lap').textContent = isPractice ? `LAP ${t.lap}` : `LAP ${t.lap}/${t.totalLaps}`;
  $<HTMLElement>('hud-gap').textContent = isPractice
    ? `基準 ${circuit.referenceLapSec.toFixed(1)}s`
    : t.gapAhead !== null
      ? `-${t.gapAhead.toFixed(2)}s`
      : 'LEADER';
  $<HTMLElement>('hud-laptime').textContent = `${t.lapTime.toFixed(2)}s`;
  $<HTMLElement>('hud-bestlap').textContent = t.bestLap ? `PB ${t.bestLap.toFixed(2)}s` : 'PB --.--';
  $<HTMLElement>('hud-weather').textContent = t.weather === 'RAIN' ? `🌧️ ${t.trackTemp}°C` : `☀️ ${t.trackTemp}°C`;

  // --- Batch B: Iconic F1 Racing SFX Triggers ---
  if (simActive) {
    if (t.startLights > prevStartLights) {
      audio.playStartBeep(false);
    } else if (prevStartLights > 0 && t.startLights === 0) {
      audio.playStartBeep(true);
    }
    if (t.startLights === 0 && t.gear !== prevGear && t.gear >= 1 && prevGear >= 1) {
      audio.playGearShift(t.gear > prevGear);
    }
    if (t.drsActive && !prevDrsActive) {
      audio.playDrsOpen();
    }
    if (t.apexFlash > 0.45 && prevApexFlash <= 0.2) {
      audio.playApexChime();
    }
    if (t.carContactFlash > 0.35 && prevContactFlash <= 0.15) {
      audio.playImpact(0.85);
    }
    const nowMs = performance.now();
    if (t.cameraShake > 0.36 && t.speedKmh > 65 && nowMs - lastKerbBumpMs > 170) {
      audio.playKerbBump();
      lastKerbBumpMs = nowMs;
    }
    prevStartLights = t.startLights;
    prevGear = t.gear;
    prevDrsActive = t.drsActive;
    prevApexFlash = t.apexFlash;
    prevContactFlash = t.carContactFlash;
  }

  // --- Batch B: Live Delta Bar & 3-Sector Splits (S1 / S2 / S3) ---
  const deltaBar = $<HTMLElement>('hud-delta-bar');
  if (t.startLights === 0 && !t.raceFinished) {
    deltaBar.classList.remove('hidden');

    if (!hasCrossedStartLine) {
      if (t.trackProgress < 0.25) {
        hasCrossedStartLine = true;
        lapStartOffset = t.lapTime;
        sectorStartTime = t.lapTime;
        currentSectorIdx = 0;
        sectorClasses[0] = 'active';
        sectorClasses[1] = '';
        sectorClasses[2] = '';
        syncSectorPips();
      }
    }

    const deltaValEl = $<HTMLElement>('delta-val');
    const fillEl = $<HTMLElement>('delta-fill');

    if (!hasCrossedStartLine) {
      // Rolling off the starting grid behind the Start/Finish line
      deltaValEl.textContent = '--.--s';
      deltaValEl.className = 'delta-readout';
      fillEl.style.left = '50%';
      fillEl.style.width = '0%';
    } else {
      // Detect lap wrap -> score Sector 3 and reset sector pips
      if (t.lap !== prevLapNum) {
        const s3Ref = Math.max(1, circuit.referenceLapSec - circuit.getReferenceTimeAt(2 / 3));
        const s3Dur = t.lastLap ? Math.max(0.5, t.lastLap - sectorStartTime) : s3Ref;
        const faster = bestSectors[2] === null || s3Dur < bestSectors[2];
        sectorClasses[2] = s3Dur <= s3Ref ? 'purple' : faster ? 'green' : 'amber';
        if (faster) bestSectors[2] = s3Dur;
        if (simActive) audio.playSectorChime(s3Dur <= s3Ref || faster);
        prevLapNum = t.lap;
        lapStartOffset = 0;
        currentSectorIdx = 0;
        sectorStartTime = 0;
        sectorClasses[0] = 'active';
        sectorClasses[1] = '';
        syncSectorPips();
      } else {
        const secIdx = t.trackProgress < 1 / 3 ? 0 : t.trackProgress < 2 / 3 ? 1 : 2;
        if (secIdx > currentSectorIdx) {
          const refStart = circuit.getReferenceTimeAt(currentSectorIdx / 3);
          const refEnd = circuit.getReferenceTimeAt((currentSectorIdx + 1) / 3);
          const refSec = Math.max(1, refEnd - refStart);
          const secDur = Math.max(0.5, t.lapTime - sectorStartTime);
          const faster = bestSectors[currentSectorIdx] === null || secDur < bestSectors[currentSectorIdx]!;
          sectorClasses[currentSectorIdx] = secDur <= refSec ? 'purple' : faster ? 'green' : 'amber';
          if (faster) bestSectors[currentSectorIdx] = secDur;
          if (simActive) audio.playSectorChime(secDur <= refSec || faster);
          currentSectorIdx = secIdx;
          sectorStartTime = t.lapTime;
          sectorClasses[secIdx] = 'active';
          syncSectorPips();
        }
      }

      const elapsed = Math.max(0, t.lapTime - lapStartOffset);
      const baseRefAtP = circuit.getReferenceTimeAt(t.trackProgress);
      const targetScale = t.bestLap && t.bestLap > 10 ? t.bestLap / circuit.referenceLapSec : 1;
      const targetAtP = baseRefAtP * targetScale;
      const delta = elapsed > 0.25 ? THREE.MathUtils.clamp(elapsed - targetAtP, -9.99, 9.99) : 0;
      deltaValEl.textContent = `${delta >= 0 ? '+' : ''}${delta.toFixed(2)}s`;
      deltaValEl.className = delta <= -0.02 ? 'delta-readout ahead' : delta >= 0.02 ? 'delta-readout behind' : 'delta-readout';

      const norm = THREE.MathUtils.clamp(delta / 2.5, -1, 1);
      const pct = Math.abs(norm) * 50;
      if (norm <= 0) {
        fillEl.style.left = '50%';
        fillEl.style.width = `${pct.toFixed(1)}%`;
        fillEl.style.backgroundColor = '#34d399';
      } else {
        fillEl.style.left = `${(50 - pct).toFixed(1)}%`;
        fillEl.style.width = `${pct.toFixed(1)}%`;
        fillEl.style.backgroundColor = '#f87171';
      }
    }
  } else {
    deltaBar.classList.add('hidden');
  }

  // --- Batch B: GT7 / F1 Proximity Blind-Spot Radar Arc ---
  const radarEl = $<HTMLElement>('hud-proximity-radar');
  if (!isPractice && t.startLights === 0 && !t.raceFinished && engine.rivals.length > 0) {
    const levels: Record<(typeof RADAR_IDS)[number], 0 | 1 | 2> = {
      'rad-fl': 0,
      'rad-fr': 0,
      'rad-l': 0,
      'rad-r': 0,
      'rad-rl': 0,
      'rad-rr': 0,
    };
    const sinH = Math.sin(engine.heading);
    const cosH = Math.cos(engine.heading);
    let anyClose = false;
    for (const r of engine.rivals) {
      const dx = r.position.x - engine.position.x;
      const dz = r.position.z - engine.position.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > 196) continue; // 14m radius
      anyClose = true;
      const fwd = dx * sinH + dz * cosH;
      const driverRight = -dx * cosH + dz * sinH;
      const sev: 1 | 2 = distSq < 42.25 ? 2 : 1; // <6.5m danger, <14m warn
      let seg: (typeof RADAR_IDS)[number];
      if (fwd > 3.2) seg = driverRight >= 0 ? 'rad-fr' : 'rad-fl';
      else if (fwd < -3.2) seg = driverRight >= 0 ? 'rad-rr' : 'rad-rl';
      else seg = driverRight >= 0 ? 'rad-r' : 'rad-l';
      if (sev > levels[seg]) levels[seg] = sev;
    }
    radarEl.classList.toggle('visible', anyClose);
    if (anyClose) {
      for (const id of RADAR_IDS) {
        const pathEl = document.getElementById(id);
        if (!pathEl) continue;
        const lv = levels[id];
        pathEl.setAttribute('class', lv === 2 ? 'rad-seg danger' : lv === 1 ? 'rad-seg warn' : 'rad-seg');
      }
    }
  } else {
    radarEl.classList.remove('visible');
  }

  // --- Batch B: High-Speed Peripheral Radial Speed-Lines ---
  const speedLinesEl = document.getElementById('hud-speedlines');
  if (speedLinesEl) {
    if (prefersReducedMotion || inputManager.settings.cameraComfort === 'COMFORT' || t.startLights > 0) {
      speedLinesEl.style.opacity = '0';
    } else {
      const base = THREE.MathUtils.clamp((t.speedKmh - 245) / 85, 0, 1);
      const boost = (t.drsActive ? 0.22 : 0) + (t.ersMode === 'OVERTAKE' && t.throttle > 0.3 ? 0.16 : 0);
      const op = t.speedKmh > 220 ? Math.min(0.68, base * 0.54 + (base > 0.05 ? boost : boost * 0.55)) : 0;
      speedLinesEl.style.opacity = op.toFixed(3);
    }
  }

  // Compact Dynamic 22-Car Timing Tower (P1-P3 + Player ±2)
  const lbEl = $<HTMLElement>('hud-leaderboard');
  if (isPractice || t.finishOrder.length <= 1) {
    lbEl.classList.add('hidden');
  } else {
    lbEl.classList.remove('hidden');
    lbUpdateTimer -= dt;
    if (lbUpdateTimer <= 0) {
      lbUpdateTimer = 0.2;
      const order = t.finishOrder;
      const pIdx = order.findIndex((e) => e.isPlayer);
      const shown = new Set<number>();
      for (let i = 0; i < Math.min(3, order.length); i++) shown.add(i);
      if (pIdx >= 0) {
        for (let i = Math.max(0, pIdx - 2); i <= Math.min(order.length - 1, pIdx + 2); i++) {
          shown.add(i);
        }
      }
      const sortedIdx = Array.from(shown).sort((a, b) => a - b);
      let html = '';
      let prev = -1;
      for (const idx of sortedIdx) {
        if (prev >= 0 && idx > prev + 1) html += '<div class="lb-sep">···</div>';
        const entry = order[idx];
        const shortName = entry.isPlayer ? 'YOU' : entry.name.split(' ')[0];
        const gapStr = entry.isPlayer && t.gapAhead !== null ? `-${t.gapAhead.toFixed(1)}s` : '';
        html += `<div class="lb-row${entry.isPlayer ? ' is-player' : ''}"><span class="lb-pos">P${idx + 1}</span><span class="lb-dot" style="background:${entry.color}"></span><span class="lb-code">${entry.code}</span><span class="lb-name">${shortName}</span><span class="lb-gap">${gapStr}</span></div>`;
        prev = idx;
      }
      lbEl.innerHTML = html;
    }
  }

  // Circular-Arc RPM Gauge + Speed + Gear + Pedals
  $<HTMLElement>('hud-speed').textContent = String(t.speedKmh);
  const gearEl = $<HTMLElement>('hud-gear');
  gearEl.textContent = t.gear === -1 ? 'R' : String(t.gear);
  gearEl.style.color = t.gear === -1 ? '#f87171' : 'var(--gold-bright)';

  const rpmNorm = THREE.MathUtils.clamp((t.rpm - 4200) / 8600, 0.04, 1);
  const rpmArc = document.getElementById('hud-rpm-arc');
  if (rpmArc) {
    rpmArc.setAttribute('stroke-dashoffset', String(Math.round(RPM_ARC_LEN * (1 - rpmNorm))));
  }

  $<HTMLElement>('hud-steer-dot').style.left = `${50 - t.wheelNorm * 46}%`;
  $<HTMLElement>('hud-gas-fill').style.height = `${Math.round(t.throttle * 100)}%`;
  $<HTMLElement>('hud-brk-fill').style.height = `${Math.round(t.brake * 100)}%`;
  $<HTMLElement>('hud-pedals').classList.toggle('precision', input.precisionPedal);

  const drsEl = $<HTMLElement>('hud-drs');
  if (t.drsActive) {
    drsEl.textContent = 'DRS ON';
    drsEl.className = 'pill drs-active';
  } else if (t.drsAvailable) {
    drsEl.textContent = 'DRS [Spc]';
    drsEl.className = 'pill drs-ready';
  } else {
    drsEl.textContent = 'DRS';
    drsEl.className = 'pill drs-off';
  }

  const cruiseEl = $<HTMLElement>('hud-cruise');
  if (t.cruiseActive) {
    cruiseEl.textContent = `HOLD ${t.cruiseTargetKmh}`;
    cruiseEl.className = 'pill cruise-on';
  } else {
    cruiseEl.textContent = 'HOLD [H]';
    cruiseEl.className = 'pill cruise-off';
  }

  $<HTMLElement>('hud-ers-fill').style.width = `${Math.round(t.ersBattery)}%`;
  $<HTMLElement>('hud-ers-mode').textContent = `AETHER ERS · ${t.ersMode}`;
  $<HTMLElement>('hud-ers-pct').textContent = `${Math.round(t.ersBattery)}%`;

  // F1 5-Red-Lights Start Gantry
  const lightsEl = $<HTMLElement>('start-lights');
  if (t.startLights > 0 || t.startGoFlash > 0.7) {
    lightsEl.classList.remove('hidden');
    lightsEl.querySelectorAll<HTMLElement>('.start-lamp').forEach((lamp, idx) => {
      if (t.startLights > 0) lamp.className = idx < t.startLights ? 'start-lamp lit' : 'start-lamp';
      else lamp.className = 'start-lamp go';
    });
  } else {
    lightsEl.classList.add('hidden');
  }

  if (newPbFlash > 0) newPbFlash = Math.max(0, newPbFlash - dt);

  const aeroEl = $<HTMLElement>('hud-aero-state');
  if (t.startLights > 0) {
    aeroEl.textContent = '🚦 準備起跑 — 踩住油門等紅燈全滅！';
    aeroEl.className = 'banner-warn';
  } else if (t.startGoFlash > 0.2) {
    aeroEl.textContent = '🟢 LIGHTS OUT · 全速發車！';
    aeroEl.className = 'banner-slip';
  } else if (newPbFlash > 0) {
    aeroEl.textContent = '★ NEW PERSONAL BEST · 已更新個人影子車 ★';
    aeroEl.className = 'banner-apex';
  } else if (t.isRolledOver) {
    aeroEl.textContent = `💥 翻車事故 · 自動扶正 ${t.crashRecoverTimer.toFixed(1)}s`;
    aeroEl.className = 'banner-warn';
  } else if (t.rollRisk > 0.72) {
    aeroEl.textContent = '⚠ 內輪離地！鬆油反打救車';
    aeroEl.className = 'banner-warn';
  } else if (t.carContactFlash > 0.1) {
    aeroEl.textContent = '⚡ 車體碰撞 CONTACT';
    aeroEl.className = 'banner-warn';
  } else if (t.pitPhase === 'BOX') {
    aeroEl.textContent = `🔧 進站換胎 ${t.pitTimer.toFixed(1)}s`;
    aeroEl.className = 'banner-pit';
  } else if (t.inPitLane) {
    aeroEl.textContent = 'PIT LIMIT 80 KM/H — 停入金色格';
    aeroEl.className = 'banner-pit';
  } else if (t.apexFlash > 0.1) {
    aeroEl.textContent = '✦ PERFECT APEX +ERS ✦';
    aeroEl.className = 'banner-apex';
  } else if (t.slipstream > 0.25) {
    aeroEl.textContent = `💨 尾流牽引 +${Math.round(t.slipstream * 18)}%`;
    aeroEl.className = 'banner-slip';
  } else if (t.dirtyAir > 0.35) {
    aeroEl.textContent = '🌪️ 髒空氣（前輪下壓力下降）';
    aeroEl.className = 'banner-warn';
  } else if (t.rainCountdown !== null && t.rainCountdown > 0 && t.rainCountdown <= 18) {
    aeroEl.textContent = `☁️ 氣象預報：約 ${Math.ceil(t.rainCountdown)} 秒後落雨`;
    aeroEl.className = 'banner-pit';
  } else {
    const look1 = circuit.getSampleAt((t.trackProgress + 0.028) % 1).curvature;
    const look2 = circuit.getSampleAt((t.trackProgress + 0.048) % 1).curvature;
    const aheadCurv = Math.abs(look1) >= Math.abs(look2) ? look1 : look2;
    const absCurv = Math.abs(aheadCurv);
    const safeKmh = absCurv > 0.008 ? Math.min(255, Math.round((39 / Math.sqrt(absCurv * 18)) * 3.6)) : 999;
    if (absCurv > 0.0085 && t.speedKmh > safeKmh + 18) {
      aeroEl.textContent = aheadCurv > 0 ? '前方右彎 ▶ · 建議輕煞入彎' : '◀ 前方左彎 · 建議輕煞入彎';
      aeroEl.className = 'banner-pit';
    } else {
      aeroEl.textContent = '';
      aeroEl.className = '';
    }
  }

  const spec = TYRE_SPECS[t.compound];
  const compEl = $<HTMLElement>('hud-compound');
  compEl.textContent = spec.zhName;
  compEl.style.color = spec.color;

  const wheelIds = ['w-fl', 'w-fr', 'w-rl', 'w-rr'];
  for (let i = 0; i < 4; i++) {
    const w = t.wheels[i];
    const el = $<HTMLElement>(wheelIds[i]);
    el.style.borderColor = tempToColor(w.surfaceTemp, spec.optTempMin, spec.optTempMax);
    el.innerHTML = `<span>${Math.round(w.surfaceTemp)}°</span><small>${Math.round(w.wear)}%</small>`;
  }

  if (mfdHideTimer > 0) {
    mfdHideTimer -= dt;
    if (mfdHideTimer <= 0) mfdPanel.classList.add('hidden');
  }
  const boxBtn = $<HTMLButtonElement>('btn-box');
  boxBtn.classList.toggle('active', t.pitCallActive);
  boxBtn.textContent = t.pitCallActive ? `✓ 已預約進站 (${TYRE_SPECS[t.nextPitCompound].label})` : '📞 預約今圈進站 [B]';
  $<HTMLElement>('mfd-box-status').textContent = t.pitCallActive ? 'BOX THIS LAP' : 'STAY OUT';
  for (const comp of ['SOFT', 'MEDIUM', 'HARD', 'INTER'] as TyreCompound[]) {
    $<HTMLButtonElement>(`btn-pit-${comp.toLowerCase()}`).classList.toggle('selected', t.nextPitCompound === comp);
  }

  if (t.raceFinished && !finishShown) {
    finishShown = true;
    enterResults();
  }

  const gripLimitHit = t.brakeLockup || t.understeerSlip > 0.28 || t.rollRisk > 0.72;
  $<HTMLElement>('hud-pod').classList.toggle('grip-warn', gripLimitHit);

  drawMinimap();
}

// --- Main Loop ---
let lastTime = performance.now();
const camTarget = new THREE.Vector3();
const camLook = new THREE.Vector3();
const garageLookCur = new THREE.Vector3(1.1, 0.85, 0);

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) lastTime = performance.now();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Boot directly into Splash Screen with LIVE 3D Skyship Horizon!
enterSplash();

let bootDismissed = false;
function dismissLoadingScreen(): void {
  if (bootDismissed) return;
  bootDismissed = true;
  const bar = document.getElementById('load-bar-fill');
  const st = document.getElementById('load-status');
  const scr = document.getElementById('loading-screen');
  if (bar) bar.style.width = '100%';
  if (st) st.textContent = '空域整備完成';
  if (scr) requestAnimationFrame(() => scr.classList.add('done'));
}

function animate(now: number): void {
  requestAnimationFrame(animate);
  if (document.hidden) return;

  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  const inSkyWorld = screenMode === 'SPLASH' || screenMode === 'TITLE' || screenMode === 'AIRSHIP';
  const inGarage = screenMode === 'PADDOCK' || screenMode === 'TRAINING';
  const inBriefing = screenMode === 'BRIEFING';
  const inResults = screenMode === 'RESULTS';
  const isRain =
    (screenMode === 'RACING' && engine.telemetry.weather === 'RAIN') ||
    (inBriefing && selectedWeatherMode === 'RAIN');

  const targetBg = inGarage ? garageSkyColor : isRain ? rainSkyColor : inSkyWorld ? duskSkyColor : drySkyColor;
  const targetFog = inGarage ? garageSkyColor : isRain ? rainSkyColor : new THREE.Color(0x9bd7f8);
  const targetFogDensity = inGarage
    ? 0.013
    : inSkyWorld && telescopeMode
      ? 0.00018
      : inSkyWorld
        ? 0.00072
        : inBriefing
          ? 0.00055
          : isRain
            ? 0.0028
            : 0.0011;
  (scene.background as THREE.Color).lerp(targetBg, 0.08);
  if (scene.fog instanceof THREE.FogExp2) {
    scene.fog.color.lerp(targetFog, 0.08);
    scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, targetFogDensity, 0.08);
  }
  sunLight.intensity = THREE.MathUtils.lerp(sunLight.intensity, inGarage ? 0.85 : isRain ? 1.1 : 2.25, 0.08);

  rainPoints.visible = isRain && (screenMode === 'RACING' || screenMode === 'BRIEFING');
  if (rainPoints.visible) {
    if (screenMode === 'BRIEFING') {
      rainPoints.position.set(camera.position.x, camera.position.y - 12, camera.position.z);
    } else {
      rainPoints.position.set(engine.position.x, engine.position.y, engine.position.z);
    }
    const arr = rainGeo.attributes.position.array as Float32Array;
    for (let i = 0; i < rainCount; i++) {
      arr[i * 3 + 1] -= 42 * dt;
      if (arr[i * 3 + 1] < -5) arr[i * 3 + 1] = 40;
    }
    rainGeo.attributes.position.needsUpdate = true;
  }

  // Keep Airship Autopilot cruising in background while in Hangar or Training
  if (inGarage && airshipWorld.autopilotTarget) {
    airshipWorld.step(dt, { forward: false, backward: false, left: false, right: false }, true);
    if (airshipWorld.arrivedIslandNotice) {
      const isl = airshipWorld.arrivedIslandNotice;
      $<HTMLElement>('arrival-toast-text').textContent = `⚓ 浮空艇已抵達【${isl.name}】泊艇碼頭！`;
      arrivalToast.classList.remove('hidden');
    }
  }

  if (inSkyWorld) {
    const activeInput =
      screenMode === 'AIRSHIP' && !telescopeMode && !bridgeDrawerOpen && !starMapOpen && !settingsOpen
        ? airshipKeys
        : { forward: false, backward: false, left: false, right: false };
    lastAirshipTelem = airshipWorld.step(dt, activeInput, screenMode !== 'AIRSHIP');

    if (screenMode === 'SPLASH' || screenMode === 'TITLE') {
      airshipWorld.updateHeroCamera(camera, dt, screenMode, now);
    } else if (telescopeMode) {
      // Smooth zoom-scaled keyboard fine panning
      const panRate = (1.15 / Math.sqrt(airshipWorld.telescopeZoom * 0.75)) * dt;
      if (scopePanKeys.left) airshipWorld.telescopeYaw += panRate;
      if (scopePanKeys.right) airshipWorld.telescopeYaw -= panRate;
      if (scopePanKeys.up) airshipWorld.telescopePitch = THREE.MathUtils.clamp(airshipWorld.telescopePitch + panRate * 0.75, -0.55, 0.48);
      if (scopePanKeys.down) airshipWorld.telescopePitch = THREE.MathUtils.clamp(airshipWorld.telescopePitch - panRate * 0.75, -0.55, 0.48);

      airshipWorld.updateTelescopeCamera(camera, dt);
      airshipUiTimer -= dt;
      if (airshipUiTimer <= 0) {
        airshipUiTimer = 0.08;
        updateTelescopeHud();
      }
    } else {
      airshipWorld.updateCamera(camera, dt);
      airshipUiTimer -= dt;
      if (airshipUiTimer <= 0 && !photoMode) {
        airshipUiTimer = 0.2;
        updateAirshipHud(lastAirshipTelem);
      }
    }
    audio.update(4200, 0, false, 0, false);
  } else if (inGarage) {
    inputManager.pollGamepad();
    garage.update(dt);

    const displaySetup = hoveredSetup ?? equippedSetup;
    const rideH = SUSPENSION_PARTS[displaySetup.suspension].rideHeightOffset * 0.6;
    playerRig.root.position.set(0, 0.25 + rideH, 0);
    playerRig.root.rotation.set(0, garage.turntable.rotation.y + 0.55, 0);
    playerRig.updateVisuals({
      speed: 0,
      steer: Math.sin(garage.turntable.rotation.y * 1.6) * 0.14,
      drsActive: false,
      ersOvertake: false,
      brakeTemp: 300,
      compound: displaySetup.compound,
      aeroWing: displaySetup.aeroWing,
      etherCore: displaySetup.etherCore,
      bodyRoll: 0,
      bodyPitch: 0,
      dt,
    });

    // Pure Hangar Showroom Camera Presets (Concept ② Top)
    let desiredFov = 46;
    if (hangarCamPreset === 'front') {
      camTarget.set(1.2, 1.35, 6.2);
      camLook.set(0.65, 0.72, 0.3);
      desiredFov = 42;
    } else if (hangarCamPreset === 'rear') {
      camTarget.set(-2.9, 1.85, -5.8);
      camLook.set(0.55, 0.82, -0.4);
      desiredFov = 44;
    } else if (hangarCamPreset === 'orbit') {
      if (!canvasDragging) hangarOrbitAngle += dt * 0.16;
      const r = 7.9;
      camTarget.set(
        Math.sin(hangarOrbitAngle) * r * Math.cos(hangarOrbitPitch),
        1.15 + Math.sin(hangarOrbitPitch) * r * 0.85,
        Math.cos(hangarOrbitAngle) * r * Math.cos(hangarOrbitPitch)
      );
      camLook.set(1.15, 0.85, 0);
      desiredFov = 46;
    } else {
      // 'hero' 3/4 showroom framing cleanly left of the right tuning drawer
      const gentle = Math.sin(now * 0.00035) * 0.12;
      const ang = 0.64 + gentle;
      camTarget.set(Math.sin(ang) * 7.6, 2.25, Math.cos(ang) * 7.6);
      camLook.set(1.2, 0.82, 0);
      desiredFov = 45;
    }
    const k = 1 - Math.exp(-5.5 * dt);
    camera.position.lerp(camTarget, k);
    garageLookCur.lerp(camLook, k);
    camera.lookAt(garageLookCur);
    camera.fov += (desiredFov - camera.fov) * k;
    camera.updateProjectionMatrix();
    audio.update(4200, 0, false, 0, false);
  } else if (inBriefing) {
    // Fullscreen 3D Aerial Orbit cleanly framing the Floating Island Circuit below the high cloud deck
    briefingOrbitAngle += dt * 0.095;
    const cx = (trackBounds.minX + trackBounds.maxX) * 0.5;
    const cz = (trackBounds.minZ + trackBounds.maxZ) * 0.5;
    const span = Math.max(trackBounds.maxX - trackBounds.minX, trackBounds.maxZ - trackBounds.minZ);
    const radius = Math.min(155, Math.max(118, span * 0.34));
    camTarget.set(cx + Math.sin(briefingOrbitAngle) * radius, 54, cz + Math.cos(briefingOrbitAngle) * radius);
    camera.position.lerp(camTarget, 1 - Math.exp(-3.8 * dt));
    // Shift look slightly left of track center so the circuit & landmark sit cleanly on the right side
    camLook.set(cx - Math.cos(briefingOrbitAngle) * 26, 4, cz + Math.sin(briefingOrbitAngle) * 26);
    camera.lookAt(camLook);
    camera.fov += (48 - camera.fov) * (1 - Math.exp(-4 * dt));
    camera.updateProjectionMatrix();
    audio.update(4200, 0, false, 0, false);
  } else if (inResults) {
    // Cinematic Slow-Orbit Post-Race Celebration Camera around Player's Racer (Concept ③ Bottom)
    resultsOrbitAngle += dt * 0.24;
    const r = 8.8;
    camTarget.set(
      engine.position.x + Math.sin(resultsOrbitAngle) * r,
      engine.position.y + 2.35,
      engine.position.z + Math.cos(resultsOrbitAngle) * r
    );
    camera.position.lerp(camTarget, 1 - Math.exp(-3.2 * dt));
    camLook.set(engine.position.x, engine.position.y + 0.9, engine.position.z);
    camera.lookAt(camLook);
    camera.fov += (46 - camera.fov) * (1 - Math.exp(-4 * dt));
    camera.updateProjectionMatrix();
    audio.update(4200, 0, false, 0, false);
  } else {
    // RACING MODE
    const simRunning = !pauseOpen && !settingsOpen;
    if (simRunning) {
      inputManager.pollGamepad();
      engine.step(dt, input);
    }

    playerRig.root.position.copy(engine.position);
    if (engine.telemetry.isRolledOver) {
      playerRig.root.quaternion.copy(engine.crashQuaternion);
    } else {
      playerRig.root.rotation.set(0, engine.heading, 0);
    }
    playerRig.updateVisuals({
      speed: engine.speed,
      steer: engine.telemetry.wheelNorm,
      drsActive: engine.telemetry.drsActive,
      ersOvertake: engine.telemetry.ersMode === 'OVERTAKE' && engine.telemetry.throttle > 0.2,
      brakeTemp: engine.telemetry.brakeTemp,
      compound: engine.telemetry.compound,
      aeroWing: engine.setup.aeroWing,
      etherCore: engine.setup.etherCore,
      bodyRoll: engine.telemetry.isRolledOver ? 0 : engine.telemetry.bodyRoll,
      bodyPitch: engine.telemetry.isRolledOver ? 0 : engine.telemetry.bodyPitch,
      dt,
    });

    for (const r of engine.rivals) {
      const rig = rivalRigs.get(r.id);
      if (!rig) continue;
      rig.root.position.copy(r.position);
      rig.root.rotation.y = r.heading;
      rig.updateVisuals({
        speed: r.speed,
        steer: r.steerNorm,
        drsActive: r.drsActive,
        ersOvertake: r.ersBattery > 20 && r.speed > 55,
        brakeTemp: r.brakeTemp,
        compound: r.compound,
        aeroWing: r.setup.aeroWing,
        etherCore: r.setup.etherCore,
        bodyRoll: r.bodyRoll,
        bodyPitch: r.bodyPitch,
        dt,
      });
    }

    if (simRunning) {
      tyreEffects.update({
        carPos: engine.position,
        carHeading: engine.heading,
        speed: engine.speed,
        telemetry: engine.telemetry,
        rivals: engine.rivals,
        dt,
      });
      ghostSystem.update({
        lapTime: engine.telemetry.lapTime,
        playerPos: engine.position,
        playerHeading: engine.heading,
        recordingActive: engine.telemetry.startLights === 0 && !engine.telemetry.raceFinished,
        showGhost: ghostVisible && engine.telemetry.startLights === 0,
        dt,
      });
    }

    cameraRig.update({
      camera,
      carPos: engine.position,
      carHeading: engine.heading,
      telemetry: engine.telemetry,
      mode: cameraMode,
      comfort: inputManager.settings.cameraComfort,
      dt,
    });

    audio.update(
      engine.telemetry.rpm,
      engine.telemetry.throttle,
      engine.telemetry.ersMode === 'OVERTAKE',
      engine.telemetry.slipAudio,
      simRunning,
      engine.telemetry.speedKmh,
      engine.telemetry.drsActive
    );

    updateRacingHud(dt);
  }

  renderer.render(scene, camera);
  if (!bootDismissed) dismissLoadingScreen();
}

requestAnimationFrame(animate);
