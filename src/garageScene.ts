import * as THREE from 'three';

export interface GarageRig {
  group: THREE.Group;
  turntable: THREE.Group;
  update: (dt: number) => void;
}

/**
 * Independent 3D Sky-Port Hangar / Garage Environment
 * Completely separate from the race circuit: polished slate hangar floor,
 * rotating gold-rimmed car turntable, architectural sky-port pillars,
 * gantry ceiling beams, and warm key/rim spotlights.
 */
export function createSkyPortGarage(): GarageRig {
  const group = new THREE.Group();

  // 1. Polished Hangar Floor with subtle procedural tile grid
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 512;
  floorCanvas.height = 512;
  const ctx = floorCanvas.getContext('2d')!;
  ctx.fillStyle = '#142033';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(212, 176, 106, 0.14)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  const floorTex = new THREE.CanvasTexture(floorCanvas);
  floorTex.wrapS = THREE.RepeatWrapping;
  floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(14, 14);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(46, 48),
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.32,
      metalness: 0.35,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  group.add(floor);

  // Outer brass safety perimeter ring on hangar floor
  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(11.2, 11.6, 64),
    new THREE.MeshBasicMaterial({ color: 0xd4b06a, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
  );
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.02;
  group.add(outerRing);

  // 2. Elevated Circular Turntable Podium (Satin obsidian astrolabe compass deck — zero glare hotspot!)
  const turntable = new THREE.Group();
  const deckCanvas = document.createElement('canvas');
  deckCanvas.width = 512;
  deckCanvas.height = 512;
  const dctx = deckCanvas.getContext('2d')!;
  const grad = dctx.createRadialGradient(256, 256, 28, 256, 256, 256);
  grad.addColorStop(0.0, '#1f2e47');
  grad.addColorStop(0.62, '#142136');
  grad.addColorStop(1.0, '#0d1626');
  dctx.fillStyle = grad;
  dctx.fillRect(0, 0, 512, 512);
  // Subtle Granblue engraved astrolabe compass rings on turntable top
  dctx.strokeStyle = 'rgba(212, 174, 102, 0.28)';
  dctx.lineWidth = 2;
  for (const r of [90, 165, 224]) {
    dctx.beginPath();
    dctx.arc(256, 256, r, 0, Math.PI * 2);
    dctx.stroke();
  }
  dctx.strokeStyle = 'rgba(125, 211, 252, 0.16)';
  dctx.lineWidth = 1.5;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    dctx.beginPath();
    dctx.moveTo(256 + Math.cos(a) * 90, 256 + Math.sin(a) * 90);
    dctx.lineTo(256 + Math.cos(a) * 230, 256 + Math.sin(a) * 230);
    dctx.stroke();
  }
  const deckTex = new THREE.CanvasTexture(deckCanvas);
  deckTex.colorSpace = THREE.SRGBColorSpace;

  const baseDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(5.2, 5.65, 0.24, 48),
    new THREE.MeshStandardMaterial({
      map: deckTex,
      roughness: 0.72,
      metalness: 0.18,
    })
  );
  baseDisc.position.y = 0.12;
  baseDisc.receiveShadow = true;
  turntable.add(baseDisc);

  const goldRim = new THREE.Mesh(
    new THREE.TorusGeometry(5.28, 0.09, 12, 64),
    new THREE.MeshStandardMaterial({ color: 0xd6aa54, roughness: 0.28, metalness: 0.85 })
  );
  goldRim.rotation.x = Math.PI / 2;
  goldRim.position.y = 0.23;
  turntable.add(goldRim);

  const cyanGlowRing = new THREE.Mesh(
    new THREE.TorusGeometry(4.85, 0.036, 8, 64),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 })
  );
  cyanGlowRing.rotation.x = Math.PI / 2;
  cyanGlowRing.position.y = 0.25;
  turntable.add(cyanGlowRing);

  // Turntable radial alignment stripes
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xd9b36c, transparent: true, opacity: 0.42 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.015, 0.92), stripeMat);
    stripe.position.set(Math.sin(a) * 4.2, 0.245, Math.cos(a) * 4.2);
    stripe.rotation.y = a;
    turntable.add(stripe);
  }
  group.add(turntable);

  // 3. Enclosed Sky-Port Hangar Architecture (Pillars, Arches, Back Wall, Tool Cabinets)
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x0f1b2e, roughness: 0.72, metalness: 0.22 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1e304d, roughness: 0.55, metalness: 0.38 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4b06a, roughness: 0.28, metalness: 0.82 });
  const lightStripMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd });

  // Curved semi-enclosed hangar wall (leaves a panoramic sky window on one side!)
  const wallGeo = new THREE.CylinderGeometry(28, 28, 16, 36, 1, true, Math.PI * 0.22, Math.PI * 1.56);
  const wallMesh = new THREE.Mesh(wallGeo, wallMat);
  wallMesh.material.side = THREE.BackSide;
  wallMesh.position.y = 8;
  group.add(wallMesh);

  // Hangar ceiling canopy ring
  const ceiling = new THREE.Mesh(
    new THREE.CylinderGeometry(28, 28, 0.6, 36),
    new THREE.MeshStandardMaterial({ color: 0x0b1524, roughness: 0.85, metalness: 0.18 })
  );
  ceiling.position.y = 16;
  group.add(ceiling);

  // 6 Architectural Pillars with golden trim & vertical LED strips around the hangar
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + 0.35;
    const px = Math.sin(angle) * 18.5;
    const pz = Math.cos(angle) * 18.5;

    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 15.6, 1.4), pillarMat);
    pillar.position.set(px, 7.8, pz);
    pillar.lookAt(0, 7.8, 0);
    group.add(pillar);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.32, 1.56), brassMat);
    trim.position.set(px, 2.2, pz);
    trim.lookAt(0, 2.2, 0);
    group.add(trim);

    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 11.0, 0.16), lightStripMat);
    strip.position.set(px * 0.94, 7.8, pz * 0.94);
    strip.lookAt(0, 7.8, 0);
    group.add(strip);
  }

  // Overhead Glowing Halo Light Fixture above the car
  const haloFixture = new THREE.Mesh(
    new THREE.TorusGeometry(6.2, 0.18, 10, 48),
    new THREE.MeshBasicMaterial({ color: 0xfff3d1 })
  );
  haloFixture.rotation.x = Math.PI / 2;
  haloFixture.position.y = 9.5;
  group.add(haloFixture);

  // Pit Equipment & Spare Aero Wing Rack in background for authentic garage atmosphere
  const rackMat = new THREE.MeshStandardMaterial({ color: 0x263854, roughness: 0.52, metalness: 0.42 });
  for (const [rx, rz, rot] of [
    [-10.5, -8.5, 0.55],
    [10.2, -9.2, -0.6],
    [-11.8, 5.5, 1.2],
  ] as [number, number, number][]) {
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.5, 1.1), rackMat);
    cabinet.position.set(rx, 0.75, rz);
    cabinet.rotation.y = rot;
    group.add(cabinet);

    const topAccent = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.12, 1.16), brassMat);
    topAccent.position.set(rx, 1.54, rz);
    topAccent.rotation.y = rot;
    group.add(topAccent);

    // Holographic telemetry display screen on each bay station
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 1.25),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
    );
    screen.position.set(rx, 2.65, rz);
    screen.rotation.y = rot;
    group.add(screen);
  }

  // Balanced 3-Point Automotive Studio Lighting (warm champagne key + crisp sky rim + soft warm back fill — zero floor hotspot!)
  const keyLight = new THREE.DirectionalLight(0xfff0d4, 1.45);
  keyLight.position.set(8, 12, 9);
  group.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x7cc8ff, 0.95);
  rimLight.position.set(-10, 7, -9);
  group.add(rimLight);

  const fillLight = new THREE.PointLight(0xf6d38b, 26, 36, 1.8);
  fillLight.position.set(0, 8.5, -9);
  group.add(fillLight);

  const update = (dt: number): void => {
    turntable.rotation.y += dt * 0.16;
  };

  return { group, turntable, update };
}
