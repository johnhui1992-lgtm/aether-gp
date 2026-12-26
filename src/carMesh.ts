import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  AERO_PARTS,
  AeroWingId,
  ETHER_PARTS,
  EtherCoreId,
  TYRE_SPECS,
  TyreCompound,
} from './types';

export interface CarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  drsFlap: THREE.Mesh;
  rearWingAssembly: THREE.Group;
  frontWingAssembly: THREE.Group;
  etherCore: THREE.Mesh;
  etherGlowMat: THREE.MeshStandardMaterial;
  tyreRingMats: THREE.MeshBasicMaterial[];
  brakeDiscMats: THREE.MeshStandardMaterial[];
  frontWheelPivots: THREE.Group[];
  wheels: THREE.Mesh[];
  boostFlame: THREE.Mesh;
  boostFlameMat: THREE.MeshBasicMaterial;
  updateVisuals: (opts: {
    speed: number;
    steer: number;
    drsActive: boolean;
    ersOvertake: boolean;
    brakeTemp: number;
    compound: TyreCompound;
    aeroWing: AeroWingId;
    etherCore: EtherCoreId;
    bodyRoll: number;
    bodyPitch: number;
    dt: number;
  }) => void;
}

export function createGranblueRacerMesh(
  primaryHex = 0xf4efe6,
  secondaryHex = 0x1d3b6b,
  goldHex = 0xd9b36c,
  castShadow = true
): CarRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const bodyMat = new THREE.MeshStandardMaterial({ color: primaryHex, roughness: 0.34, metalness: 0.18 });
  const accentMat = new THREE.MeshStandardMaterial({ color: secondaryHex, roughness: 0.38, metalness: 0.35 });
  const goldMat = new THREE.MeshStandardMaterial({ color: goldHex, roughness: 0.25, metalness: 0.82 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b2230, roughness: 0.72, metalness: 0.2 });
  const etherGlowMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.4,
    roughness: 0.15,
    metalness: 0.1,
  });

  // Sculpted monocoque + nose
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.48, 3.4), bodyMat);
  chassis.position.set(0, 0.48, 0.15);
  chassis.castShadow = castShadow;
  bodyGroup.add(chassis);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.56, 2.2, 6), bodyMat);
  nose.rotation.x = Math.PI / 2;
  nose.rotation.y = Math.PI / 6;
  nose.scale.set(1.0, 1.0, 0.48);
  nose.position.set(0, 0.42, 2.55);
  nose.castShadow = castShadow;
  bodyGroup.add(nose);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 3.8), goldMat);
  spine.position.set(0, 0.76, 0.45);
  bodyGroup.add(spine);

  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 2.05), accentMat);
    pod.position.set(side * 0.78, 0.46, -0.15);
    pod.castShadow = castShadow;
    bodyGroup.add(pod);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 2.12), goldMat);
    trim.position.set(side * 1.06, 0.62, -0.15);
    bodyGroup.add(trim);
  }

  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.75 })
  );
  canopy.scale.set(0.95, 0.72, 1.65);
  canopy.position.set(0, 0.68, 0.1);
  bodyGroup.add(canopy);

  // Glowing Ether Crystal Core (changes color per EtherCoreId!)
  const etherCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.29, 0), etherGlowMat);
  etherCore.scale.set(1.0, 0.9, 1.85);
  etherCore.position.set(0, 0.88, -0.95);
  bodyGroup.add(etherCore);

  const noseCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), etherGlowMat);
  noseCrystal.scale.set(1, 0.8, 2.0);
  noseCrystal.position.set(0, 0.4, 3.6);
  bodyGroup.add(noseCrystal);

  // Front Wing Assembly (scales with AeroWingId)
  const frontWingAssembly = new THREE.Group();
  const frontWing = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.09, 0.65), accentMat);
  frontWing.position.set(0, 0.24, 3.05);
  frontWing.castShadow = castShadow;
  frontWingAssembly.add(frontWing);

  const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.06, 0.12), goldMat);
  frontTrim.position.set(0, 0.28, 3.35);
  frontWingAssembly.add(frontTrim);

  for (const side of [-1, 1]) {
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.72), goldMat);
    endplate.position.set(side * 1.2, 0.36, 3.05);
    frontWingAssembly.add(endplate);
  }
  bodyGroup.add(frontWingAssembly);

  // Rear Wing Assembly (width & flap pitch visibly reflect chosen Aero Wing part + DRS!)
  const rearWingAssembly = new THREE.Group();
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.62), goldMat);
    strut.position.set(side * 0.96, 0.85, -1.95);
    rearWingAssembly.add(strut);
  }
  const rearLower = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 0.45), accentMat);
  rearLower.position.set(0, 1.02, -1.98);
  rearWingAssembly.add(rearLower);

  const drsFlap = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.07, 0.42), goldMat);
  drsFlap.position.set(0, 1.22, -1.98);
  drsFlap.rotation.x = 0.28;
  rearWingAssembly.add(drsFlap);
  bodyGroup.add(rearWingAssembly);

  const boostFlameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 });
  const boostFlame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.65, 8), boostFlameMat);
  boostFlame.rotation.x = -Math.PI / 2;
  boostFlame.position.set(0, 0.52, -2.6);
  boostFlame.visible = false;
  bodyGroup.add(boostFlame);

  // Four Wheels (stay grounded while bodyGroup rolls/pitches!)
  const wheelCoords: [number, number, number, boolean][] = [
    [-1.12, 0.38, 1.85, true],
    [1.12, 0.38, 1.85, true],
    [-1.18, 0.42, -1.45, false],
    [1.18, 0.42, -1.45, false],
  ];

  const tyreRingMats: THREE.MeshBasicMaterial[] = [];
  const brakeDiscMats: THREE.MeshStandardMaterial[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const wheels: THREE.Mesh[] = [];

  for (const [wx, wy, wz, isFront] of wheelCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);

    const radius = isFront ? 0.38 : 0.42;
    const width = isFront ? 0.38 : 0.46;
    const wheelMesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 20), darkMat);
    wheelMesh.rotation.z = Math.PI / 2;
    wheelMesh.castShadow = castShadow;

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.02, 12), goldMat);
    wheelMesh.add(rim);

    const ringMat = new THREE.MeshBasicMaterial({ color: TYRE_SPECS.MEDIUM.hex });
    tyreRingMats.push(ringMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.76, 0.035, 6, 20), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = (wx < 0 ? 1 : -1) * (width * 0.5 + 0.01);
    wheelMesh.add(ring);

    const discMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      emissive: 0xff4500,
      emissiveIntensity: 0,
      roughness: 0.4,
    });
    brakeDiscMats.push(discMat);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.44, radius * 0.44, 0.08, 12), discMat);
    disc.rotation.z = Math.PI / 2;
    disc.position.x = (wx < 0 ? 1 : -1) * 0.16;
    pivot.add(disc);

    pivot.add(wheelMesh);
    root.add(pivot);
    wheels.push(wheelMesh);
    if (isFront) frontWheelPivots.push(pivot);
  }

  return {
    root,
    bodyGroup,
    drsFlap,
    rearWingAssembly,
    frontWingAssembly,
    etherCore,
    etherGlowMat,
    tyreRingMats,
    brakeDiscMats,
    frontWheelPivots,
    wheels,
    boostFlame,
    boostFlameMat,
    updateVisuals({
      speed,
      steer,
      drsActive,
      ersOvertake,
      brakeTemp,
      compound,
      aeroWing,
      etherCore: coreId,
      bodyRoll,
      bodyPitch,
      dt,
    }) {
      const spin = (speed / 0.4) * dt;
      for (const w of wheels) w.rotation.x += spin;
      for (const p of frontWheelPivots) p.rotation.y = steer * 0.42;

      // Visible suspension body roll & acceleration/braking pitch!
      bodyGroup.rotation.z = bodyRoll;
      bodyGroup.rotation.x = bodyPitch;

      // Aero wing visual sync (Low-Drag sleek vs High-Downforce wide/steep + DRS open!)
      const aeroSpec = AERO_PARTS[aeroWing];
      const targetWingScale = aeroSpec.wingScaleX;
      rearWingAssembly.scale.x += (targetWingScale - rearWingAssembly.scale.x) * Math.min(1, 10 * dt);
      frontWingAssembly.scale.x += (targetWingScale - frontWingAssembly.scale.x) * Math.min(1, 10 * dt);

      const targetDrsRot = drsActive ? -0.02 : aeroSpec.wingAngleVisual;
      drsFlap.rotation.x += (targetDrsRot - drsFlap.rotation.x) * Math.min(1, 12 * dt);

      // Ether core visual sync (Amber Sprint / Cyan Hybrid / Violet Overdrive)
      const coreSpec = ETHER_PARTS[coreId];
      etherGlowMat.color.setHex(coreSpec.coreColorHex);
      etherGlowMat.emissive.setHex(coreSpec.emissiveHex);
      etherGlowMat.emissiveIntensity = ersOvertake ? 2.9 : drsActive ? 2.1 : 1.3;
      boostFlameMat.color.setHex(coreSpec.coreColorHex);
      boostFlame.visible = ersOvertake && speed > 10;
      if (boostFlame.visible) {
        boostFlame.scale.set(1, 0.8 + Math.random() * 0.45, 1);
      }

      // Compound ring colour
      const compHex = TYRE_SPECS[compound].hex;
      for (const m of tyreRingMats) m.color.setHex(compHex);

      // Glowing brake discs
      const glow = THREE.MathUtils.clamp((brakeTemp - 420) / 360, 0, 1.8);
      for (const dm of brakeDiscMats) dm.emissiveIntensity = glow;
    },
  };
}

function createContactShadowPlane(): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 512);

  // Soft outer ambient occlusion penumbra
  const gOuter = ctx.createRadialGradient(128, 260, 18, 128, 260, 124);
  gOuter.addColorStop(0.0, 'rgba(4, 9, 18, 0.72)');
  gOuter.addColorStop(0.45, 'rgba(4, 9, 18, 0.42)');
  gOuter.addColorStop(0.78, 'rgba(4, 9, 18, 0.14)');
  gOuter.addColorStop(1.0, 'rgba(4, 9, 18, 0.0)');
  ctx.save();
  ctx.scale(1.0, 1.82);
  ctx.fillStyle = gOuter;
  ctx.beginPath();
  ctx.arc(128, 143, 124, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Tight dark under-chassis & tyre-contact core shadows
  const wheels: [number, number, number, number][] = [
    [54, 134, 24, 42],
    [202, 134, 24, 42],
    [48, 376, 28, 48],
    [208, 376, 28, 48],
  ];
  for (const [wx, wy, rx, ry] of wheels) {
    const gw = ctx.createRadialGradient(wx, wy, 4, wx, wy, ry);
    gw.addColorStop(0.0, 'rgba(2, 6, 14, 0.78)');
    gw.addColorStop(1.0, 'rgba(2, 6, 14, 0.0)');
    ctx.save();
    ctx.translate(wx, wy);
    ctx.scale(rx / ry, 1.0);
    ctx.fillStyle = gw;
    ctx.beginPath();
    ctx.arc(0, 0, ry, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.9,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.25, 6.25), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0.014, 0.25);
  mesh.renderOrder = -1;
  mesh.name = 'Aether_Contact_Shadow';
  return mesh;
}

function disposeObjectTree(root: THREE.Object3D, keep?: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj === keep) return;
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && typeof m.dispose === 'function') m.dispose();
      }
    }
  });
}

/**
 * Loads the Blender-sculpted AETHER-01 V3.1 hero .glb and seamlessly mounts it into
 * an existing CarRig, wiring all live physics & Hangar animations:
 * - Body_Group roll/pitch
 * - Front_Wing_Assembly scale
 * - 3 modular airship-school rear wings (Wing_LOW / Wing_BALANCED / Wing_HIGH) + DRS flaps
 * - 3 concentric counter-rotating Astral Halo thruster rings
 * - Steering front wheel pivots (including floating wheel guards!) + 4 spinning astrolabe wheels
 * - Dynamic tyre compound sidewall ring color, brake disc glow, and Ether Core color/ERS burst
 */
export async function attachHeroV3Glb(
  rig: CarRig,
  url = `${import.meta.env.BASE_URL}models/aether_01_v3.glb`,
  envMap?: THREE.Texture
): Promise<void> {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);
  const model = gltf.scene;

  const compoundMats: THREE.MeshStandardMaterial[] = [];
  const brakeMats: THREE.MeshStandardMaterial[] = [];
  const etherMats: THREE.MeshStandardMaterial[] = [];
  const featherMats: THREE.MeshStandardMaterial[] = [];

  model.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const isMajor =
      obj.name.startsWith('SM_Body') ||
      obj.name.startsWith('SM_Wheel') ||
      obj.name.startsWith('SM_Front_Wing');
    obj.castShadow = isMajor;
    obj.receiveShadow = false;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!(m instanceof THREE.MeshStandardMaterial)) continue;
      if (m instanceof THREE.MeshPhysicalMaterial) {
        m.clearcoat = 0;
        m.clearcoatRoughness = 1;
        m.sheen = 0;
        m.transmission = 0;
        m.ior = 1.5;
      }

      const lname = m.name.toLowerCase();
      if (envMap) {
        m.envMap = envMap;
        // Calibrated per-material IBL response for authentic Granblue Relink richness
        if (lname.includes('aether_hero_pbr')) {
          m.envMapIntensity = 1.28;
          m.emissiveIntensity = 1.55;
        } else if (lname.includes('champagne_gold')) {
          m.envMapIntensity = 1.45;
          m.metalness = 0.92;
          m.roughness = 0.24;
        } else if (lname.includes('granblue_cerulean')) {
          m.envMapIntensity = 1.32;
          m.metalness = 0.48;
          m.roughness = 0.22;
        } else if (lname.includes('porcelain_ivory')) {
          m.envMapIntensity = 0.72;
          m.metalness = 0.06;
          m.roughness = 0.26;
        } else if (lname.includes('mahogany')) {
          m.envMapIntensity = 0.95;
          m.metalness = 0.04;
          m.roughness = 0.26;
        } else if (lname.includes('tyre_rubber')) {
          m.envMapIntensity = 0.24;
          m.metalness = 0.02;
          m.roughness = 0.82;
        } else if (lname.includes('slate_indigo')) {
          m.envMapIntensity = 0.92;
          m.metalness = 0.46;
          m.roughness = 0.36;
        } else {
          m.envMapIntensity = 0.95;
        }
      }

      if (lname.includes('tyre_compound_ring') && !compoundMats.includes(m)) {
        compoundMats.push(m);
      } else if (lname.includes('brake_disc') && !brakeMats.includes(m)) {
        brakeMats.push(m);
      } else if (lname.includes('ether_glow') && !etherMats.includes(m)) {
        etherMats.push(m);
      } else if (lname.includes('ether_feather') && !featherMats.includes(m)) {
        m.transparent = true;
        m.opacity = 0.78;
        m.depthWrite = false;
        featherMats.push(m);
      } else if (lname.includes('crystal_canopy')) {
        // True smoked-sapphire translucent glass revealing the sculpted dark cockpit interior!
        m.transparent = true;
        m.opacity = 0.56;
        m.depthWrite = false;
        m.color.setHex(0x0d3f7a);
        m.roughness = 0.05;
        m.metalness = 0.30;
        if (envMap) m.envMapIntensity = 2.05;
      }
      m.needsUpdate = true;
    }
  });

  const bodyGroup = model.getObjectByName('Body_Group') ?? model;
  const frontWing = model.getObjectByName('Front_Wing_Assembly');
  const wingLow = model.getObjectByName('Wing_LOW');
  const wingBal = model.getObjectByName('Wing_BALANCED');
  const wingHigh = model.getObjectByName('Wing_HIGH');

  const drsLow = model.getObjectByName('DRS_Flap_LOW');
  const drsBal = model.getObjectByName('DRS_Flap_BALANCED');
  const drsHigh = model.getObjectByName('DRS_Flap_HIGH');

  const haloInner = model.getObjectByName('Thruster_Halo_Inner');
  const haloMid = model.getObjectByName('Thruster_Halo_Mid');
  const haloOuter = model.getObjectByName('Thruster_Halo_Outer');

  const frontPivots = [
    model.getObjectByName('Wheel_Pivot_FL'),
    model.getObjectByName('Wheel_Pivot_FR'),
  ].filter((o): o is THREE.Object3D => Boolean(o));

  const spinWheels = [
    model.getObjectByName('Wheel_Spin_FL'),
    model.getObjectByName('Wheel_Spin_FR'),
    model.getObjectByName('Wheel_Spin_RL'),
    model.getObjectByName('Wheel_Spin_RR'),
  ].filter((o): o is THREE.Object3D => Boolean(o));

  // Reparent ERS boost flame cone cleanly behind the Astral Halo nozzle
  rig.boostFlame.position.set(0, 0.52, -2.65);
  bodyGroup.add(rig.boostFlame);

  // Dispose replaced procedural placeholder meshes to prevent GPU memory leaks!
  while (rig.root.children.length > 0) {
    const oldChild = rig.root.children[0];
    rig.root.remove(oldChild);
    disposeObjectTree(oldChild, rig.boostFlame);
  }
  rig.root.add(createContactShadowPlane());
  rig.root.add(model);

  let drsPitchCur = 0.15;

  rig.updateVisuals = ({
    speed,
    steer,
    drsActive,
    ersOvertake,
    brakeTemp,
    compound,
    aeroWing,
    etherCore: coreId,
    bodyRoll,
    bodyPitch,
    dt,
  }) => {
    // 1. Wheel spin & steering (front wheel guards steer smoothly with front pivots!)
    const spin = (speed / 0.4) * dt;
    for (const w of spinWheels) w.rotation.x += spin;
    for (const p of frontPivots) p.rotation.y = steer * 0.42;

    // 2. Suspension body roll & pitch
    bodyGroup.rotation.z = bodyRoll;
    bodyGroup.rotation.x = bodyPitch;

    // 3. Modular Hangar Airship-School Rear Wing Swap (Engella low-drag / Astral balanced / Avenir high-df)
    if (wingLow) wingLow.visible = aeroWing === 'low-drag';
    if (wingBal) wingBal.visible = aeroWing === 'balanced';
    if (wingHigh) wingHigh.visible = aeroWing === 'high-df';

    const aeroSpec = AERO_PARTS[aeroWing];
    if (frontWing) {
      frontWing.scale.x += (aeroSpec.wingScaleX - frontWing.scale.x) * Math.min(1, 10 * dt);
    }

    // Active DRS flap pitch
    const targetDrsRot = drsActive ? -0.18 : aeroSpec.wingAngleVisual * 0.7;
    drsPitchCur += (targetDrsRot - drsPitchCur) * Math.min(1, 12 * dt);
    if (drsLow) drsLow.rotation.x = drsPitchCur;
    if (drsBal) drsBal.rotation.x = drsPitchCur;
    if (drsHigh) drsHigh.rotation.x = drsPitchCur;

    // 4. Concentric counter-rotating Astral Halo thruster rings
    const haloSpeed = (0.75 + Math.abs(speed) * 0.055) * (ersOvertake ? 2.6 : drsActive ? 1.5 : 1.0);
    if (haloInner) haloInner.rotation.z += haloSpeed * 1.4 * dt;
    if (haloMid) haloMid.rotation.z -= haloSpeed * 0.95 * dt;
    if (haloOuter) haloOuter.rotation.z += haloSpeed * 0.65 * dt;

    // 5. Ether Core glow & ERS boost flame
    const coreSpec = ETHER_PARTS[coreId];
    const glowInt = ersOvertake ? 3.2 : drsActive ? 2.3 : 1.5;
    for (const m of etherMats) {
      m.color.setHex(coreSpec.coreColorHex);
      m.emissive.setHex(coreSpec.emissiveHex);
      m.emissiveIntensity = glowInt;
    }
    for (const m of featherMats) {
      m.color.setHex(coreSpec.coreColorHex);
      m.emissive.setHex(coreSpec.emissiveHex);
      m.emissiveIntensity = glowInt * 0.78;
    }
    rig.boostFlameMat.color.setHex(coreSpec.coreColorHex);
    rig.boostFlame.visible = ersOvertake && speed > 10;
    if (rig.boostFlame.visible) {
      rig.boostFlame.scale.set(1.15, 0.85 + Math.random() * 0.45, 1.15);
    }

    // 6. Tyre Compound sidewall ring color (Soft Red / Medium Yellow / Hard White / Inter Green)
    const compHex = TYRE_SPECS[compound].hex;
    for (const m of compoundMats) {
      m.color.setHex(compHex);
      m.emissive.setHex(compHex);
    }

    // 7. Brake disc thermal glow
    const brakeGlow = THREE.MathUtils.clamp((brakeTemp - 420) / 360, 0, 2.2);
    for (const dm of brakeMats) dm.emissiveIntensity = brakeGlow;
  };
}
