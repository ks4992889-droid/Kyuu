import * as THREE from '../../vendor/three.module.min.js';
import { PAINT_FINISHES } from '../data/cars.js';
import { getCarTextures } from './CarTextures.js';

/**
 * Builds a closed outward-wound lofted BufferGeometry from cross-section rings ordered clockwise around +Z.
 */
function buildLoftFromRings(rings, capFront = true, capRear = true) {
  const ptsPerRing = rings[0].length;
  const positions = [];
  const indices = [];

  for (const ring of rings) {
    for (const p of ring) positions.push(p[0], p[1], p[2]);
  }
  for (let r = 0; r < rings.length - 1; r++) {
    for (let p = 0; p < ptsPerRing; p++) {
      const nextP = (p + 1) % ptsPerRing;
      const a = r * ptsPerRing + p;
      const b = r * ptsPerRing + nextP;
      const c = (r + 1) * ptsPerRing + p;
      const d = (r + 1) * ptsPerRing + nextP;
      indices.push(a, b, c, b, d, c);
    }
  }
  if (capRear) {
    const cIdx = positions.length / 3;
    const r0 = rings[0];
    let cy = 0;
    for (const p of r0) cy += p[1];
    positions.push(0, cy / ptsPerRing, r0[0][2]);
    for (let p = 0; p < ptsPerRing; p++) {
      indices.push(cIdx, (p + 1) % ptsPerRing, p);
    }
  }
  if (capFront) {
    const cIdx = positions.length / 3;
    const rl = rings[rings.length - 1];
    const base = (rings.length - 1) * ptsPerRing;
    let cy = 0;
    for (const p of rl) cy += p[1];
    positions.push(0, cy / ptsPerRing, rl[0][2]);
    for (let p = 0; p < ptsPerRing; p++) {
      indices.push(cIdx, base + p, base + ((p + 1) % ptsPerRing));
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted wide-and-low hypercar outer tub + haunches with recessed center cockpit bay.
 */
function buildXOneBodyGeometry(L, W) {
  const halfL = L * 0.5;
  const halfW = W * 0.5;
  const zStations = [-1.0, -0.92, -0.78, -0.60, -0.40, -0.20, 0.0, 0.22, 0.44, 0.64, 0.80, 0.92, 1.0];
  const rings = zStations.map((nz) => {
    const z = nz * halfL;
    let wScale = 0.96;
    if (nz < -0.80) wScale = 0.82 + (nz + 1.0) * 0.85;
    else if (nz < -0.35) wScale = 1.0; // Muscular rear haunches
    else if (nz < 0.30) {
      // Deep concave side air intake waist
      const u = (nz + 0.35) / 0.65;
      wScale = 1.0 - Math.sin(u * Math.PI) * 0.18;
    } else if (nz < 0.78) wScale = 0.99; // Sculpted front fender flare
    else wScale = 0.99 - Math.pow((nz - 0.78) / 0.22, 1.35) * 0.24;

    const yBot = nz < -0.78 ? 0.14 + ((-0.78 - nz) / 0.22) * 0.16 : nz > 0.86 ? 0.13 + ((nz - 0.86) / 0.14) * 0.05 : 0.13;
    const isCockpitZone = nz > -0.36 && nz < 0.36;
    let yDeck = 0.58;
    if (nz < -0.45) yDeck = 0.63 - (1 - (nz + 1.0) / 0.55) * 0.06;
    else if (nz < 0.32) yDeck = 0.61 - ((nz + 0.45) / 0.77) * 0.08;
    else if (nz < 0.86) yDeck = 0.53 - Math.pow((nz - 0.32) / 0.54, 1.45) * 0.21;
    else yDeck = 0.32 - ((nz - 0.86) / 0.14) * 0.10;

    const hw = halfW * wScale;
    const hwTop = hw * (nz > 0.75 ? 0.68 : 0.74);
    const hwBot = hw * 0.91;
    // Lower center crown inside cockpit zone so interior seats/console sit cleanly inside the tub!
    const yCrown = isCockpitZone ? 0.26 : yDeck + 0.025;
    const yShoulder = yDeck - 0.05;
    const yMid = yBot + (yShoulder - yBot) * 0.48;

    return [
      [0, yBot, z],
      [hwBot, yBot + 0.025, z],
      [hw, yMid, z],
      [hw * 0.94, yShoulder, z],
      [hwTop, yDeck, z],
      [0, yCrown, z],
      [-hwTop, yDeck, z],
      [-hw * 0.94, yShoulder, z],
      [-hw, yMid, z],
      [-hwBot, yBot + 0.025, z]
    ];
  });
  return buildLoftFromRings(rings);
}

/**
 * Curved low hypercar hood panel flanked by raised front fenders.
 */
function buildXOneHoodGeometry(L, W) {
  const halfL = L * 0.5;
  const halfW = W * 0.5;
  const zStations = [0.24, 0.40, 0.58, 0.74, 0.88, 0.97];
  const rings = zStations.map((nz) => {
    const z = nz * halfL;
    const u = (nz - 0.24) / 0.73;
    const hw = halfW * (0.56 - u * 0.16);
    const yCenter = 0.55 - Math.pow(u, 1.35) * 0.27;
    const yEdge = yCenter + 0.028 - u * 0.015;
    return [
      [0, yCenter - 0.03, z],
      [hw, yEdge - 0.025, z],
      [hw * 0.88, yEdge, z],
      [0, yCenter, z],
      [-hw * 0.88, yEdge, z],
      [-hw, yEdge - 0.025, z]
    ];
  });
  return buildLoftFromRings(rings);
}

/**
 * Curved panoramic windshield & canopy glasshouse.
 */
function buildXOneWindshieldGeometry(L, W, H) {
  const halfL = L * 0.5;
  const halfW = W * 0.5;
  const stations = [
    { z: -0.44 * halfL, yBot: 0.61, yTop: 0.68, hwBot: halfW * 0.54, hwTop: halfW * 0.34 },
    { z: -0.22 * halfL, yBot: 0.61, yTop: H * 0.96, hwBot: halfW * 0.60, hwTop: halfW * 0.45 },
    { z: 0.04 * halfL, yBot: 0.59, yTop: H * 1.01, hwBot: halfW * 0.61, hwTop: halfW * 0.46 },
    { z: 0.26 * halfL, yBot: 0.54, yTop: H * 0.86, hwBot: halfW * 0.58, hwTop: halfW * 0.42 },
    { z: 0.44 * halfL, yBot: 0.49, yTop: 0.54, hwBot: halfW * 0.50, hwTop: halfW * 0.31 }
  ];
  const rings = stations.map((s) => [
    [0, s.yBot, s.z],
    [s.hwBot, s.yBot, s.z],
    [s.hwTop, s.yTop - 0.025, s.z],
    [0, s.yTop, s.z],
    [-s.hwTop, s.yTop - 0.025, s.z],
    [-s.hwBot, s.yBot, s.z]
  ]);
  return buildLoftFromRings(rings, false, false);
}

/**
 * Sculpted contoured butterfly door shell + window glass + attached wing mirror.
 */
function buildButterflyDoor(side, L, W, H, bodyMat, carbonMat, cyanMat, glassMat) {
  const hingePivot = new THREE.Group();
  // Hinge mounted at upper-front A-pillar cowl corner so door lifts up & outward cleanly
  const hingeX = side * (W * 0.42);
  const hingeY = 0.56;
  const hingeZ = L * 0.17;
  hingePivot.position.set(hingeX, hingeY, hingeZ);

  const doorBody = new THREE.Group();
  // Positive shape X maps to negative Z after rotateY(+Math.PI / 2), extending door backward from front hinge
  const doorLen = L * 0.31;

  // Sculpted tapered door panel using curved extruded spline profile
  const doorShape = new THREE.Shape();
  doorShape.moveTo(0, -0.24);
  doorShape.quadraticCurveTo(doorLen * 0.45, -0.27, doorLen, -0.21);
  doorShape.quadraticCurveTo(doorLen * 1.04, -0.04, doorLen * 0.92, 0.08);
  doorShape.quadraticCurveTo(doorLen * 0.45, 0.11, 0.02, 0.04);
  doorShape.closePath();

  const doorGeo = new THREE.ExtrudeGeometry(doorShape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.024,
    bevelSegments: 3
  });
  doorGeo.rotateY(Math.PI / 2);
  const panel = new THREE.Mesh(doorGeo, bodyMat);
  panel.position.set(side > 0 ? 0.01 : -0.10, -0.02, 0.0);
  panel.castShadow = true;
  doorBody.add(panel);

  // Gloss carbon & electric-cyan lower aero sill blade on door
  const sillTrim = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, doorLen * 0.92), carbonMat);
  sillTrim.position.set(side * 0.06, -0.23, -doorLen * 0.48);
  doorBody.add(sillTrim);

  const cyanBelt = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.025, doorLen * 0.86), cyanMat);
  cyanBelt.position.set(side * 0.045, 0.045, -doorLen * 0.48);
  doorBody.add(cyanBelt);

  // Curved frameless butterfly door side window
  const winShape = new THREE.Shape();
  winShape.moveTo(0.08, 0.05);
  winShape.lineTo(doorLen * 0.88, 0.08);
  winShape.quadraticCurveTo(doorLen * 0.72, H * 0.39, doorLen * 0.34, H * 0.41);
  winShape.quadraticCurveTo(0.18, H * 0.32, 0.08, 0.05);
  const winGeo = new THREE.ExtrudeGeometry(winShape, { depth: 0.018, bevelEnabled: false });
  winGeo.rotateY(Math.PI / 2);
  const sideWindow = new THREE.Mesh(winGeo, glassMat);
  sideWindow.position.set(side > 0 ? -0.03 : 0.01, 0.0, 0.0);
  sideWindow.rotation.z = side * 0.24; // Tumblehome inward slope into roof canopy
  doorBody.add(sideWindow);

  // Sculpted aero wing mirror mounted directly onto the door beltline (lifts with door!)
  const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.032, 0.048), carbonMat);
  stalk.position.set(side * 0.08, 0.06, -0.18);
  stalk.rotation.z = side * 0.25;
  const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.13), bodyMat);
  mirrorCap.position.set(side * 0.15, 0.09, -0.20);
  const mirrorFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.12, 0.05),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.98, roughness: 0.05 })
  );
  mirrorFace.rotation.y = Math.PI;
  mirrorFace.position.set(side * 0.15, 0.09, -0.268);
  doorBody.add(stalk, mirrorCap, mirrorFace);

  hingePivot.add(doorBody);
  return hingePivot;
}

/**
 * Twin racing bucket seats, cockpit tub, center console, digital display & F1 steering yoke.
 */
function buildHypercarInterior(L, W, carbonMat, cyanMat, trimMat) {
  const interior = new THREE.Group();

  // Carbon floor pan & center spine tunnel
  const tubFloor = new THREE.Mesh(new THREE.BoxGeometry(W * 0.58, 0.05, L * 0.36), carbonMat);
  tubFloor.position.set(0, 0.23, -L * 0.02);
  interior.add(tubFloor);

  const centerTunnel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.20, L * 0.34), carbonMat);
  centerTunnel.position.set(0, 0.33, -L * 0.02);
  interior.add(centerTunnel);

  const consoleGlow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.015, L * 0.24), cyanMat);
  consoleGlow.position.set(0, 0.435, 0.0);
  interior.add(consoleGlow);

  // Twin Bolstered Racing Bucket Seats (driver left & passenger right)
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x171b24, roughness: 0.85, metalness: 0.08 });
  const bolsterBlue = new THREE.MeshStandardMaterial({ color: 0x0088cc, roughness: 0.65, metalness: 0.15 });

  for (const sx of [-0.30, 0.30]) {
    const seat = new THREE.Group();
    seat.position.set(sx, 0.27, -L * 0.05);

    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.44), seatMat);
    cushion.position.set(0, 0.04, 0.08);
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.48, 0.09), seatMat);
    backrest.position.set(0, 0.28, -0.14);
    backrest.rotation.x = -0.34;
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.17, 0.08), bolsterBlue);
    headrest.position.set(0, 0.54, -0.23);
    headrest.rotation.x = -0.22;

    // Side thigh & shoulder bolsters
    for (const bs of [-1, 1]) {
      const sideBolster = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.40), bolsterBlue);
      sideBolster.position.set(bs * 0.18, 0.09, 0.06);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.13), bolsterBlue);
      wing.position.set(bs * 0.17, 0.32, -0.12);
      wing.rotation.x = -0.34;
      seat.add(sideBolster, wing);
    }
    seat.add(cushion, backrest, headrest);
    interior.add(seat);
  }

  // Sculpted Dashboard Cowl, Telemetry Screen & F1 Yoke Steering Wheel (Left-Hand Drive)
  const dash = new THREE.Mesh(new THREE.BoxGeometry(W * 0.56, 0.16, 0.28), carbonMat);
  dash.position.set(0, 0.47, L * 0.14);
  const gaugeCluster = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.03), cyanMat);
  gaugeCluster.position.set(-0.30, 0.55, L * 0.08);
  const wheelYoke = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 18), trimMat);
  wheelYoke.position.set(-0.30, 0.53, L * 0.03);
  wheelYoke.rotation.x = -0.25;
  interior.add(dash, gaugeCluster, wheelYoke);

  return interior;
}

/**
 * Sculpted Multi-Spoke Turbine-Blade Alloy Wheel + Rounded Tyre + Drilled Ceramic Rotor.
 */
function buildXOneWheel(radius, width, rimStyle, accentHex, textures, isTraffic) {
  const wheelGroup = new THREE.Group();
  const tyreMat = new THREE.MeshStandardMaterial({
    color: 0x15181f,
    roughness: 0.82,
    metalness: 0.06,
    bumpMap: textures.tyreBumpMap,
    bumpScale: isTraffic ? 0 : 0.028
  });

  const tread = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width * 0.88, isTraffic ? 16 : 32).rotateZ(Math.PI / 2),
    tyreMat
  );
  tread.castShadow = !isTraffic;
  wheelGroup.add(tread);

  const sidewall = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.82, radius * 0.16, 10, isTraffic ? 16 : 30).rotateY(Math.PI / 2),
    tyreMat
  );
  wheelGroup.add(sidewall);

  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xdbe5f2,
    metalness: 0.96,
    roughness: 0.12
  });
  const cyanRimMat = new THREE.MeshStandardMaterial({
    color: 0x00c8ff,
    emissive: 0x006699,
    emissiveIntensity: 0.55,
    metalness: 0.8,
    roughness: 0.2
  });

  // Inner dark carbon rim barrel
  wheelGroup.add(new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.70, radius * 0.70, width * 0.80, 24, 1, true).rotateZ(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x1a202c, metalness: 0.8, roughness: 0.3 })
  ));

  // Cross-drilled carbon-ceramic brake rotor & painted 6-piston caliper
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.59, radius * 0.59, 0.036, 24).rotateZ(Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: textures.brakeDiscMap, color: 0xb5bfce, metalness: 0.88, roughness: 0.22 })
  );
  disc.position.x = width * 0.06;
  wheelGroup.add(disc);

  if (!isTraffic) {
    const caliper = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, radius * 0.38, radius * 0.24),
      new THREE.MeshPhysicalMaterial({ color: 0x00c8ff, metalness: 0.55, roughness: 0.22, clearcoat: 0.85 })
    );
    caliper.position.set(width * 0.08, radius * 0.26, -radius * 0.34);
    wheelGroup.add(caliper);
  }

  // Polished outer alloy rim lip & electric-blue pinstripe ring
  const lip = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.69, 0.022, 10, 30).rotateY(Math.PI / 2), alloyMat);
  lip.position.x = width * 0.38;
  const cyanRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.64, 0.011, 8, 28).rotateY(Math.PI / 2), cyanRimMat);
  cyanRing.position.x = width * 0.40;
  wheelGroup.add(lip, cyanRing);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.18, radius * 0.21, width * 0.36, 16).rotateZ(Math.PI / 2), alloyMat);
  hub.position.x = width * 0.25;
  const centerNut = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.085, radius * 0.085, width * 0.14, 6).rotateZ(Math.PI / 2),
    cyanRimMat
  );
  centerNut.position.x = width * 0.42;
  wheelGroup.add(hub, centerNut);

  const spokeCount = rimStyle === 'mesh_gt' ? 10 : rimStyle === 'turbofan' ? 12 : rimStyle === 'deep_dish' ? 6 : 7;
  const spokeGeo = new THREE.BoxGeometry(0.034, radius * 0.56, rimStyle === 'turbofan' ? 0.072 : 0.036);
  for (let i = 0; i < spokeCount; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.x = (i / spokeCount) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, alloyMat);
    spoke.position.set(width * 0.32, radius * 0.38, 0);
    spoke.rotation.z = -0.11;
    // Split V-spoke twin flange for flagship turbine alloy look
    if (rimStyle === 'turbine_alloy' || rimStyle === 'five_spoke') {
      spoke.rotation.x = 0.22;
      const twin = spoke.clone();
      twin.rotation.x = -0.22;
      pivot.add(twin);
    }
    pivot.add(spoke);
    wheelGroup.add(pivot);
  }
  return wheelGroup;
}

export function buildNeonXOneMesh(carDef, custom = {}, isTraffic = false) {
  const root = new THREE.Group();
  const textures = getCarTextures();
  const { length: L, width: W, height: H, wheelRadius, wheelWidth } = carDef.dimensions;

  const paintColor = custom.color || carDef.defaultColor;
  const finishInfo = PAINT_FINISHES.find((f) => f.id === (custom.finish || 'metallic')) || PAINT_FINISHES[0];
  const rimStyle = custom.rims || carDef.defaultRims;
  const spoilerStyle = custom.spoiler || carDef.defaultSpoiler;

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paintColor),
    metalness: Math.max(0.75, finishInfo.metalness),
    roughness: Math.min(0.24, finishInfo.roughness),
    clearcoat: Math.max(0.85, finishInfo.clearcoat),
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.6
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    map: textures.carbonMap,
    color: 0x1d222c,
    metalness: 0.38,
    roughness: 0.26,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x091624,
    metalness: 0.14,
    roughness: 0.03,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.9,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide
  });

  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x00d9ff,
    emissive: 0x00a8ff,
    emissiveIntensity: 1.15,
    metalness: 0.45,
    roughness: 0.18
  });

  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.98, roughness: 0.1 });
  const grilleMat = new THREE.MeshStandardMaterial({ map: textures.grilleMap, color: 0x1a202c, metalness: 0.55, roughness: 0.5 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x0b0f17, metalness: 0.25, roughness: 0.7, side: THREE.DoubleSide });

  // 1. Main Body Group (Sculpted Lofted Tub, Side C-Blades, Turbine Intakes & Wheel Arches)
  const mainBodyGroup = new THREE.Group();
  const bodyMesh = new THREE.Mesh(buildXOneBodyGeometry(L, W), bodyMat);
  bodyMesh.castShadow = !isTraffic;
  bodyMesh.receiveShadow = true;
  mainBodyGroup.add(bodyMesh);

  // Signature Electric-Blue & Gloss-Carbon Side C-Blades framing functional side turbine vents
  const cBladeGeo = new THREE.TorusGeometry(0.40, 0.044, 8, 22, Math.PI * 1.12);
  cBladeGeo.rotateY(Math.PI / 2);
  cBladeGeo.rotateX(-Math.PI * 0.56);
  const cCyanGeo = new THREE.TorusGeometry(0.43, 0.019, 8, 22, Math.PI * 1.08);
  cCyanGeo.rotateY(Math.PI / 2);
  cCyanGeo.rotateX(-Math.PI * 0.54);
  const turbineCoreMat = new THREE.MeshStandardMaterial({ color: 0x00c8ff, metalness: 0.85, roughness: 0.2, emissive: 0x004466, emissiveIntensity: 0.6 });
  for (const side of [-1, 1]) {
    const cCarbon = new THREE.Mesh(cBladeGeo, carbonMat);
    cCarbon.position.set(side * (W * 0.455), 0.47, -L * 0.15);
    mainBodyGroup.add(cCarbon);

    const cCyan = new THREE.Mesh(cCyanGeo, cyanGlowMat);
    cCyan.position.set(side * (W * 0.468), 0.47, -L * 0.15);
    mainBodyGroup.add(cCyan);

    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.12, 16).rotateZ(Math.PI / 2), turbineCoreMat);
    vent.position.set(side * (W * 0.405), 0.29, -L * 0.18);
    mainBodyGroup.add(vent);

    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.045, L * 0.52), carbonMat);
    skirt.position.set(side * (W * 0.47), 0.13, 0);
    mainBodyGroup.add(skirt);
  }

  // Wheel arches & liners
  const frontZ = L * 0.31;
  const rearZ = -L * 0.31;
  if (!isTraffic) {
    const archGeo = new THREE.TorusGeometry(wheelRadius * 1.13, 0.046, 8, 20, Math.PI);
    const linerGeo = new THREE.CylinderGeometry(wheelRadius * 1.07, wheelRadius * 1.07, wheelWidth * 1.1, 16, 1, true, 0, Math.PI).rotateZ(Math.PI / 2);
    for (const wz of [frontZ, rearZ]) {
      for (const side of [-1, 1]) {
        const arch = new THREE.Mesh(archGeo, carbonMat);
        arch.rotation.y = Math.PI / 2;
        arch.position.set(side * (W * 0.475), wheelRadius * 0.96, wz);
        const liner = new THREE.Mesh(linerGeo, trimMat);
        liner.position.set(side * (W * 0.415), wheelRadius * 0.96, wz);
        mainBodyGroup.add(arch, liner);
      }
    }
  }
  root.add(mainBodyGroup);

  // 2. Sculpted Curved Hood Group
  const hoodGroup = new THREE.Group();
  const hoodMesh = new THREE.Mesh(buildXOneHoodGeometry(L, W), bodyMat);
  hoodMesh.castShadow = !isTraffic;
  hoodMesh.receiveShadow = true;
  const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(W * 0.24, 0.03, 0.48), carbonMat);
  hoodVent.position.set(0, 0.49, L * 0.26);
  hoodVent.rotation.x = 0.24;
  const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.015, L * 0.32), cyanGlowMat);
  hoodStripe.position.set(0, 0.43, L * 0.32);
  hoodStripe.rotation.x = 0.28;
  hoodGroup.add(hoodMesh, hoodVent, hoodStripe);
  root.add(hoodGroup);

  // 3. Aggressive Front Bumper Group (Carbon Splitter, Side Intakes, A-Arch Electric Cyan Trim)
  const frontBumperGroup = new THREE.Group();
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, 0.042, 0.48), carbonMat);
  splitter.position.set(0, 0.135, L * 0.465);
  const centerGrille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.50, 0.15, 0.12), grilleMat);
  centerGrille.position.set(0, 0.22, L * 0.475);
  const aeroArch = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.022, 8, 20, Math.PI), cyanGlowMat);
  aeroArch.position.set(0, 0.16, L * 0.49);
  frontBumperGroup.add(splitter, centerGrille, aeroArch);

  for (const side of [-1, 1]) {
    const sideGrille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.19, 0.14, 0.12), grilleMat);
    sideGrille.position.set(side * (W * 0.34), 0.23, L * 0.46);
    sideGrille.rotation.y = side * 0.26;
    const diveWing = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.13, 0.30), carbonMat);
    diveWing.position.set(side * (W * 0.475), 0.19, L * 0.445);
    frontBumperGroup.add(sideGrille, diveWing);
  }
  root.add(frontBumperGroup);

  // 4. Rear Bumper, Massive 6-Fin Carbon Diffuser & Central Quad Titanium Exhausts
  const rearBumperGroup = new THREE.Group();
  const rearCladding = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.22, 0.24), carbonMat);
  rearCladding.position.set(0, 0.42, -L * 0.47);
  rearBumperGroup.add(rearCladding);
  root.add(rearBumperGroup);

  const diffuserGroup = new THREE.Group();
  const diffTray = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.14, 0.30), carbonMat);
  diffTray.position.set(0, 0.18, -L * 0.475);
  diffuserGroup.add(diffTray);
  for (const fx of [-0.66, -0.44, -0.22, 0.22, 0.44, 0.66]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.16, 0.34), carbonMat);
    fin.position.set(fx, 0.16, -L * 0.485);
    const finTip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.12, 0.03), cyanGlowMat);
    finTip.position.set(fx, 0.16, -L * 0.502);
    diffuserGroup.add(fin, finTip);
  }
  root.add(diffuserGroup);

  const exhaustGroup = new THREE.Group();
  const exhaustFlames = [];
  const exhaustCores = [];
  const quadOffsets = [[-0.08, 0.41], [0.08, 0.41], [-0.08, 0.30], [0.08, 0.30]];
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0x00d9ff,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const flameCoreMat = new THREE.MeshBasicMaterial({
    color: 0xf0fbff,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  for (const [ex, ey] of quadOffsets) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.056, 0.18, 12).rotateX(Math.PI / 2), chromeMat);
    pipe.position.set(ex, ey, -L * 0.495);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.88, 10).rotateX(-Math.PI / 2), flameOuterMat);
    flame.position.set(ex, ey, -L * 0.50 - 0.44);
    flame.visible = false;

    const core = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.56, 8).rotateX(-Math.PI / 2), flameCoreMat);
    core.position.set(ex, ey, -L * 0.50 - 0.28);
    core.visible = false;

    exhaustGroup.add(pipe, flame, core);
    exhaustFlames.push(flame);
    exhaustCores.push(core);
  }

  // Animated exhaust heat-shimmer ring & road-glow PointLight behind quad pipes
  const heatShimmerMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const heatShimmer = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.34, 18), heatShimmerMat);
  heatShimmer.position.set(0, 0.35, -L * 0.52 - 0.32);
  heatShimmer.visible = false;
  exhaustGroup.add(heatShimmer);

  let exhaustRoadLight = null;
  if (!isTraffic) {
    exhaustRoadLight = new THREE.PointLight(0x38bdf8, 0, 14, 1.7);
    exhaustRoadLight.position.set(0, 0.48, -L * 0.56 - 0.6);
    exhaustGroup.add(exhaustRoadLight);
  }
  root.add(exhaustGroup);

  // 5. Interior & Seats Group (visible through windshield & when butterfly doors lift!)
  const interiorGroup = buildHypercarInterior(L, W, carbonMat, cyanGlowMat, trimMat);
  root.add(interiorGroup);

  // 6. Glass Windshield, Panoramic Canopy & Engine Cover Louvers
  const windowsGroup = new THREE.Group();
  const windshield = new THREE.Mesh(buildXOneWindshieldGeometry(L, W, H), glassMat);
  windshield.castShadow = !isTraffic;
  const roofSpine = new THREE.Mesh(new THREE.BoxGeometry(W * 0.34, 0.036, L * 0.24), carbonMat);
  roofSpine.position.set(0, H * 0.995, -L * 0.04);
  const dorsalFin = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.24, L * 0.32), carbonMat);
  dorsalFin.position.set(0, H * 0.77, -L * 0.26);
  const engineGlow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.58), cyanGlowMat);
  engineGlow.position.set(0, 0.55, -L * 0.26);
  windowsGroup.add(windshield, roofSpine, dorsalFin, engineGlow);
  root.add(windowsGroup);

  // 7. Animated Butterfly / Scissor Doors (containing attached Mirrors & Side Windows)
  const doorsGroup = new THREE.Group();
  const leftDoorPivot = buildButterflyDoor(-1, L, W, H, bodyMat, carbonMat, cyanGlowMat, glassMat);
  const rightDoorPivot = buildButterflyDoor(1, L, W, H, bodyMat, carbonMat, cyanGlowMat, glassMat);
  doorsGroup.add(leftDoorPivot, rightDoorPivot);
  root.add(doorsGroup);

  // 8. Futuristic Multi-Element LED Headlights & Wraparound C-Frame LED Taillights
  const headlightsGroup = new THREE.Group();
  const headMat = new THREE.MeshStandardMaterial({ color: 0xf4fdff, emissive: 0x00e5ff, emissiveIntensity: 3.0, roughness: 0.08 });
  const lensMat = new THREE.MeshPhysicalMaterial({ color: 0xd8f3ff, metalness: 0.1, roughness: 0.04, clearcoat: 1.0, transparent: true, opacity: 0.52 });

  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.075, 0.15), lensMat);
    pod.position.set(side * (W * 0.31), 0.35, L * 0.44);
    pod.rotation.y = side * -0.24;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.025, 0.05), headMat);
    blade.position.set(side * (W * 0.31), 0.35, L * 0.462);
    blade.rotation.y = side * -0.24;
    // Vertical Mission-X style daytime running light bar
    const vertLed = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.15, 0.045), headMat);
    vertLed.position.set(side * (W * 0.41), 0.31, L * 0.435);
    headlightsGroup.add(pod, blade, vertLed);
  }

  // Forward headlight illumination cones + road SpotLight for Night & Rain driving
  const headBeamMeshes = [];
  let headSpotLight = null;
  if (!isTraffic) {
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xbef5ff,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    for (const side of [-1, 1]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.15, 11.5, 12, 1, true).rotateX(Math.PI / 2), beamMat);
      cone.position.set(side * (W * 0.30), 0.34, L * 0.48 + 5.7);
      cone.rotation.x = 0.04;
      cone.visible = false;
      headlightsGroup.add(cone);
      headBeamMeshes.push(cone);
    }
    headSpotLight = new THREE.SpotLight(0xdff8ff, 0, 44, Math.PI * 0.24, 0.65, 1.45);
    headSpotLight.position.set(0, 0.55, L * 0.48);
    headSpotLight.target.position.set(0, 0.0, L * 0.48 + 20);
    headlightsGroup.add(headSpotLight, headSpotLight.target);
  }
  root.add(headlightsGroup);

  const taillightsGroup = new THREE.Group();
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xff1e42, emissive: 0xe6002b, emissiveIntensity: 2.2 });
  for (const side of [-1, 1]) {
    const cTail = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.024, 8, 16, Math.PI * 1.15), tailMat);
    cTail.position.set(side * (W * 0.34), 0.45, -L * 0.485);
    cTail.rotation.z = side > 0 ? -Math.PI * 0.55 : Math.PI * 0.45;
    taillightsGroup.add(cTail);
  }
  const f1RainLight = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.04), tailMat);
  f1RainLight.position.set(0, 0.18, -L * 0.50);
  taillightsGroup.add(f1RainLight);
  root.add(taillightsGroup);

  // 9. Large Swan-Neck / Active Carbon Rear Wing Spoiler
  const spoilerGroup = new THREE.Group();
  spoilerGroup.position.set(0, 0.58, -L * 0.43);
  const wSpan = W * 0.94;
  if (spoilerStyle === 'street') {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(wSpan * 0.85, 0.05, 0.22), bodyMat);
    lip.position.set(0, 0.04, 0);
    spoilerGroup.add(lip);
  } else {
    const hgt = spoilerStyle === 'stock' ? 0.17 : 0.29;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(wSpan, 0.04, 0.34), carbonMat);
    wing.position.set(0, hgt, 0);
    wing.rotation.x = 0.08;
    const flap = new THREE.Mesh(new THREE.BoxGeometry(wSpan * 0.96, 0.024, 0.09), cyanGlowMat);
    flap.position.set(0, hgt + 0.024, -0.14);
    flap.rotation.x = 0.28;
    const plateL = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.22, 0.44), carbonMat);
    plateL.position.set(-wSpan * 0.5, hgt - 0.02, 0);
    const plateR = plateL.clone();
    plateR.position.x = wSpan * 0.5;
    const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.042, hgt + 0.06, 0.15), carbonMat);
    strutL.position.set(-wSpan * 0.22, hgt * 0.5, 0.04);
    strutL.rotation.x = -0.16;
    const strutR = strutL.clone();
    strutR.position.x = wSpan * 0.22;
    spoilerGroup.add(wing, flap, plateL, plateR, strutL, strutR);
  }
  if (!isTraffic) root.add(spoilerGroup);

  // 10. Four Sculpted Alloy Wheels & Rubber Tyres
  const wheelsGroup = new THREE.Group();
  const wheels = [];
  const frontSteerPivots = [];
  const wheelX = W * 0.45;
  for (const pos of [
    { x: -wheelX, z: frontZ, front: true, left: true },
    { x: wheelX, z: frontZ, front: true, left: false },
    { x: -wheelX, z: rearZ, front: false, left: true },
    { x: wheelX, z: rearZ, front: false, left: false }
  ]) {
    const pivot = new THREE.Group();
    pivot.position.set(pos.x, wheelRadius, pos.z);
    const wheelMesh = buildXOneWheel(wheelRadius, wheelWidth, rimStyle, paintColor, textures, isTraffic);
    if (pos.left) wheelMesh.rotation.y = Math.PI;
    pivot.add(wheelMesh);
    wheelsGroup.add(pivot);
    wheels.push({ mesh: wheelMesh, isLeft: pos.left, radius: wheelRadius });
    if (pos.front) frontSteerPivots.push(pivot);
  }
  root.add(wheelsGroup);

  // Interactive Animation State (Butterfly Doors, LEDs, Showcase Wheel Spin)
  let doorProgress = 0;
  let doorTarget = 0;
  let lightsEnabled = true;
  let lightsPulsePhase = 0;
  let showroomWheelSpin = false;
  let nitroFlamePhase = 0;

  return {
    root,
    wheels,
    frontSteerPivots,
    tailMat,
    headMat,
    exhaustFlames,
    exhaustRoadLight,
    headSpotLight,
    parts: {
      mainBody: mainBodyGroup,
      hood: hoodGroup,
      frontBumper: frontBumperGroup,
      rearBumper: rearBumperGroup,
      doors: doorsGroup,
      windows: windowsGroup,
      headlights: headlightsGroup,
      taillights: taillightsGroup,
      wheels: wheelsGroup,
      spoiler: spoilerGroup,
      diffuser: diffuserGroup,
      interior: interiorGroup,
      exhaust: exhaustGroup
    },
    setDoorsOpen(open) {
      doorTarget = open ? 1 : 0;
    },
    isDoorsOpen() {
      return doorTarget > 0.5;
    },
    setLightsEnabled(enabled) {
      lightsEnabled = !!enabled;
      headMat.emissiveIntensity = lightsEnabled ? 3.0 : 0.25;
      tailMat.emissiveIntensity = lightsEnabled ? 2.2 : 0.25;
    },
    isLightsEnabled() {
      return lightsEnabled;
    },
    setHeadlightBeams(enabled, useSpotLight = true) {
      const active = !!enabled;
      for (const m of headBeamMeshes) m.visible = active;
      if (headSpotLight) {
        headSpotLight.intensity = active && useSpotLight ? 16 : 0;
      }
      headMat.emissiveIntensity = active ? 3.6 : 2.6;
    },
    setShowroomWheelSpin(spin) {
      showroomWheelSpin = !!spin;
    },
    isShowroomWheelSpin() {
      return showroomWheelSpin;
    },
    updateShowroomAnimations(dt) {
      // Smooth dihedral butterfly door opening & closing (lifts rear upward +Y and outward ±X)
      if (Math.abs(doorTarget - doorProgress) > 0.001) {
        doorProgress += (doorTarget - doorProgress) * Math.min(1, dt * 5.2);
        const eased = doorProgress * doorProgress * (3 - 2 * doorProgress);
        leftDoorPivot.rotation.set(eased * 0.82, eased * 0.24, eased * 0.54);
        rightDoorPivot.rotation.set(eased * 0.82, -eased * 0.24, -eased * 0.54);
      }

      // Futuristic LED headlight & taillight pulse effect
      lightsPulsePhase += dt * 3.0;
      const pulse = 0.85 + Math.sin(lightsPulsePhase) * 0.18;
      headMat.emissiveIntensity = lightsEnabled ? 3.1 * pulse : 0.25;
      tailMat.emissiveIntensity = lightsEnabled ? 2.4 * pulse : 0.25;

      // Optional showroom wheel roll showcase
      if (showroomWheelSpin) {
        this.updateWheels(12.0, 0, dt);
      }
    },
    setBrakeLights(braking) {
      tailMat.emissiveIntensity = braking ? 5.2 : 1.8;
    },
    setNitroFlames(active, power = 1, allowLight = true) {
      nitroFlamePhase += 0.35;
      const flicker = 0.85 + Math.sin(nitroFlamePhase * 3.7) * 0.22 + Math.random() * 0.28;
      const lenScale = Math.max(0.75, flicker * power);
      for (const f of exhaustFlames) {
        f.visible = active;
        if (active) f.scale.set(1.0 + (power - 1) * 0.25, lenScale, 1.0 + (power - 1) * 0.25);
      }
      for (const c of exhaustCores) {
        c.visible = active;
        if (active) c.scale.set(1, lenScale * 0.95, 1);
      }
      heatShimmer.visible = active;
      if (active) {
        const pulse = 0.85 + Math.sin(nitroFlamePhase * 5.2) * 0.3;
        heatShimmer.scale.setScalar(pulse * Math.min(1.4, power));
        heatShimmer.rotation.z += 0.24;
        heatShimmerMat.opacity = 0.34;
      } else {
        heatShimmerMat.opacity = 0;
      }
      if (exhaustRoadLight) {
        exhaustRoadLight.intensity = active && allowLight ? (5.8 + flicker * 2.2) * power : 0;
      }
    },
    updateWheels(speedMs, steerAngle, dt) {
      const deltaAngle = (speedMs / wheelRadius) * dt;
      for (const w of wheels) {
        w.mesh.rotation.x += w.isLeft ? -deltaAngle : deltaAngle;
      }
      for (const p of frontSteerPivots) {
        p.rotation.y = steerAngle;
      }
    }
  };
}
