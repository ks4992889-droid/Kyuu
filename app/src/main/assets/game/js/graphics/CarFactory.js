import * as THREE from '../../vendor/three.module.min.js';
import { PAINT_FINISHES } from '../data/cars.js';
import { getCarTextures } from './CarTextures.js';
import { buildNeonXOneMesh } from './NeonXOneBuilder.js';

/**
 * Generates a smooth, non-boxy, multi-station lofted supercar chassis BufferGeometry.
 * Stations run from rear (-L/2) to front (+L/2), forming sculpted fenders, pinched waist,
 * curved hood, sloped nose, and diffuser-tapered tail.
 */
function buildLoftedBodyGeometry(style, L, W, H) {
  const halfL = L * 0.5;
  const halfW = W * 0.5;

  // Normalized Z stations (-1 rear to +1 front)
  const zStations = [
    -1.0, -0.94, -0.82, -0.66, -0.50, -0.32, -0.14, 0.06,
    0.26, 0.44, 0.62, 0.78, 0.90, 0.97, 1.0
  ];

  // Style modifiers for distinct silhouettes
  const isMuscle = style === 'titan';
  const isLmp = style === 'lmp1';
  const isHyper = style === 'valkyrie' || style === 'solaris';
  const isGT = style === 'sovereign';

  const hoodHeight = isMuscle ? 0.68 : isLmp ? 0.46 : isHyper ? 0.50 : 0.56;
  const noseTipY = isMuscle ? 0.36 : isLmp ? 0.22 : 0.25;
  const rearDeckY = isMuscle ? 0.74 : isLmp ? 0.56 : isGT ? 0.69 : 0.67;
  const waistPinch = isHyper ? 0.87 : isLmp ? 0.90 : 0.92;

  const rings = [];

  for (const nz of zStations) {
    const z = nz * halfL;

    // Width envelope: wide muscular haunches around rear (-0.64) and front (+0.62), pinched mid-doors
    let wScale = 0.94;
    if (nz < -0.82) {
      wScale = 0.84 + (nz + 1.0) * 0.85; // taper at rear corners
    } else if (nz < -0.35) {
      wScale = 1.0; // rear muscular haunches
    } else if (nz < 0.28) {
      // smooth waist pinch along doors
      const u = (nz + 0.35) / 0.63;
      wScale = 1.0 - Math.sin(u * Math.PI) * (1.0 - waistPinch);
    } else if (nz < 0.76) {
      wScale = 0.985; // front fender flare
    } else {
      const u = (nz - 0.76) / 0.24;
      wScale = 0.985 - Math.pow(u, 1.4) * 0.22; // sleek aerodynamic nose taper
    }

    // Bottom clearance (diffuser kickup at rear, splitter lip at front)
    let yBot = 0.15;
    if (nz < -0.80) {
      yBot = 0.15 + ((-0.80 - nz) / 0.20) * 0.16;
    } else if (nz > 0.88) {
      yBot = 0.14 + ((nz - 0.88) / 0.12) * 0.06;
    }

    // Top deck height (rear deck -> cowl -> sloped curved hood -> front bumper lip)
    let yDeck = 0.62;
    if (nz < -0.45) {
      const u = (nz + 1.0) / 0.55;
      yDeck = rearDeckY - (1 - u) * 0.06;
    } else if (nz < 0.32) {
      yDeck = rearDeckY - ((nz + 0.45) / 0.77) * (rearDeckY - hoodHeight);
    } else if (nz < 0.88) {
      const u = (nz - 0.32) / 0.56;
      yDeck = hoodHeight - Math.pow(u, 1.55) * (hoodHeight - (noseTipY + 0.12));
    } else {
      const u = (nz - 0.88) / 0.12;
      yDeck = (noseTipY + 0.12) - u * 0.12;
    }

    // Fender crest / beltline slightly tucked relative to deck center
    const yShoulder = yDeck - 0.055;
    const ySideMid = yBot + (yShoulder - yBot) * 0.48;
    const hw = halfW * wScale;
    const hwTop = hw * (nz > 0.75 ? 0.72 : 0.78);
    const hwBot = hw * 0.93;

    // 10-point cross-section clockwise around Z axis (closed smooth hull)
    const ring = [
      [0, yBot, z],                  // 0: bottom center
      [hwBot, yBot + 0.03, z],       // 1: right lower sill
      [hw, ySideMid, z],             // 2: right mid flare
      [hw * 0.94, yShoulder, z],     // 3: right beltline shoulder
      [hwTop, yDeck, z],             // 4: right hood/deck edge
      [0, yDeck + 0.035, z],         // 5: center crown (curved hood/deck)
      [-hwTop, yDeck, z],            // 6: left hood/deck edge
      [-hw * 0.94, yShoulder, z],    // 7: left beltline shoulder
      [-hw, ySideMid, z],            // 8: left mid flare
      [-hwBot, yBot + 0.03, z]       // 9: left lower sill
    ];
    rings.push(ring);
  }

  const ptsPerRing = 10;
  const positions = [];
  const indices = [];

  for (let r = 0; r < rings.length; r++) {
    for (let p = 0; p < ptsPerRing; p++) {
      positions.push(rings[r][p][0], rings[r][p][1], rings[r][p][2]);
    }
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

  // Cap rear (r = 0) and front (r = last)
  const rearCenterIdx = positions.length / 3;
  const r0 = rings[0];
  positions.push(0, (r0[0][1] + r0[5][1]) * 0.5, r0[0][2]);
  for (let p = 0; p < ptsPerRing; p++) {
    const nextP = (p + 1) % ptsPerRing;
    indices.push(rearCenterIdx, nextP, p);
  }

  const frontCenterIdx = positions.length / 3;
  const rLast = rings[rings.length - 1];
  const lastBase = (rings.length - 1) * ptsPerRing;
  positions.push(0, (rLast[0][1] + rLast[5][1]) * 0.5, rLast[0][2]);
  for (let p = 0; p < ptsPerRing; p++) {
    const nextP = (p + 1) % ptsPerRing;
    indices.push(frontCenterIdx, lastBase + p, lastBase + nextP);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sleek multi-station aerodynamic glasshouse canopy (raked windshield, curved roof, fastback rear).
 */
function buildLoftedCabinGeometry(style, L, W, H) {
  const halfL = L * 0.5;
  const halfW = W * 0.5;
  const isForwardCab = style === 'valkyrie' || style === 'solaris' || style === 'lmp1';

  const stations = isForwardCab
    ? [
        { z: -0.44 * halfL, yBot: 0.62, yTop: 0.72, hwBot: halfW * 0.66, hwTop: halfW * 0.42 },
        { z: -0.22 * halfL, yBot: 0.63, yTop: H * 0.96, hwBot: halfW * 0.70, hwTop: halfW * 0.50 },
        { z: 0.04 * halfL,  yBot: 0.62, yTop: H * 1.00, hwBot: halfW * 0.70, hwTop: halfW * 0.52 },
        { z: 0.24 * halfL,  yBot: 0.58, yTop: H * 0.89, hwBot: halfW * 0.67, hwTop: halfW * 0.49 },
        { z: 0.42 * halfL,  yBot: 0.54, yTop: 0.58, hwBot: halfW * 0.60, hwTop: halfW * 0.36 }
      ]
    : [
        { z: -0.46 * halfL, yBot: 0.66, yTop: 0.74, hwBot: halfW * 0.67, hwTop: halfW * 0.44 },
        { z: -0.24 * halfL, yBot: 0.67, yTop: H * 0.97, hwBot: halfW * 0.70, hwTop: halfW * 0.52 },
        { z: 0.00 * halfL,  yBot: 0.65, yTop: H * 1.00, hwBot: halfW * 0.70, hwTop: halfW * 0.52 },
        { z: 0.16 * halfL,  yBot: 0.62, yTop: H * 0.88, hwBot: halfW * 0.66, hwTop: halfW * 0.48 },
        { z: 0.34 * halfL,  yBot: 0.57, yTop: 0.61, hwBot: halfW * 0.60, hwTop: halfW * 0.38 }
      ];

  const rings = stations.map((s) => [
    [0, s.yBot, s.z],
    [s.hwBot, s.yBot, s.z],
    [s.hwTop, s.yTop - 0.03, s.z],
    [0, s.yTop, s.z],
    [-s.hwTop, s.yTop - 0.03, s.z],
    [-s.hwBot, s.yBot, s.z]
  ]);

  const ptsPerRing = 6;
  const positions = [];
  const indices = [];

  for (const r of rings) {
    for (const p of r) positions.push(p[0], p[1], p[2]);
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
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildWheelAssembly(radius, width, rimStyle, accentHex, textures, isTraffic) {
  const wheelGroup = new THREE.Group();

  // Contoured rubber tyre with procedural tread bump map
  const tyreMat = new THREE.MeshStandardMaterial({
    color: 0x15181f,
    roughness: 0.82,
    metalness: 0.06,
    bumpMap: textures.tyreBumpMap,
    bumpScale: isTraffic ? 0 : 0.025
  });

  const treadGeo = new THREE.CylinderGeometry(radius, radius, width * 0.88, isTraffic ? 16 : 30);
  treadGeo.rotateZ(Math.PI / 2);
  const tread = new THREE.Mesh(treadGeo, tyreMat);
  tread.castShadow = !isTraffic;
  wheelGroup.add(tread);

  // Rounded tyre shoulders (torus sidewalls)
  const sidewallGeo = new THREE.TorusGeometry(radius * 0.82, radius * 0.16, 10, isTraffic ? 16 : 28);
  sidewallGeo.rotateY(Math.PI / 2);
  const sidewall = new THREE.Mesh(sidewallGeo, tyreMat);
  wheelGroup.add(sidewall);

  // Inner dark barrel
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0x202632,
    metalness: 0.85,
    roughness: 0.28
  });
  const barrelGeo = new THREE.CylinderGeometry(radius * 0.69, radius * 0.69, width * 0.80, isTraffic ? 14 : 24, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  wheelGroup.add(new THREE.Mesh(barrelGeo, barrelMat));

  // Cross-drilled brake rotor disc
  const discGeo = new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, 0.035, isTraffic ? 14 : 24);
  discGeo.rotateZ(Math.PI / 2);
  const discMat = new THREE.MeshStandardMaterial({
    map: textures.brakeDiscMap,
    color: 0xb0bac8,
    metalness: 0.88,
    roughness: 0.24
  });
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.position.x = width * 0.06;
  wheelGroup.add(disc);

  // Painted multi-piston Brembo-style brake caliper
  if (!isTraffic) {
    const caliperMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(accentHex),
      metalness: 0.55,
      roughness: 0.25,
      clearcoat: 0.8
    });
    const caliper = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, radius * 0.36, radius * 0.22),
      caliperMat
    );
    caliper.position.set(width * 0.08, radius * 0.26, -radius * 0.34);
    wheelGroup.add(caliper);
  }

  // Polished Brushed Alloy Outer Rim Lip & Center Hub
  const alloyMat = new THREE.MeshStandardMaterial({
    color: rimStyle === 'deep_dish' ? 0xe2e8f0 : 0xc4cedc,
    metalness: 0.94,
    roughness: 0.14
  });
  const outerLipGeo = new THREE.TorusGeometry(radius * 0.68, 0.024, 10, isTraffic ? 16 : 28);
  outerLipGeo.rotateY(Math.PI / 2);
  const outerLip = new THREE.Mesh(outerLipGeo, alloyMat);
  outerLip.position.x = width * 0.38;
  wheelGroup.add(outerLip);

  const hubGeo = new THREE.CylinderGeometry(radius * 0.19, radius * 0.22, width * 0.35, 16);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, alloyMat);
  hub.position.x = width * 0.25;
  wheelGroup.add(hub);

  // Center-lock nut
  const lockNut = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.08, radius * 0.08, width * 0.12, 6).rotateZ(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(accentHex), metalness: 0.8, roughness: 0.2 })
  );
  lockNut.position.x = width * 0.42;
  wheelGroup.add(lockNut);

  // Sculpted Spokes
  const spokeCount = rimStyle === 'mesh_gt' ? 10 : rimStyle === 'turbofan' ? 12 : rimStyle === 'deep_dish' ? 6 : rimStyle === 'turbine_alloy' ? 7 : 5;
  const spokeThickness = rimStyle === 'turbofan' ? 0.075 : rimStyle === 'mesh_gt' ? 0.026 : rimStyle === 'turbine_alloy' ? 0.034 : 0.044;
  const spokeGeo = new THREE.BoxGeometry(0.036, radius * 0.56, spokeThickness);
  const spokeOffsetX = rimStyle === 'deep_dish' ? width * 0.18 : width * 0.33;

  for (let i = 0; i < spokeCount; i++) {
    const ang = (i / spokeCount) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.rotation.x = ang;
    const spoke = new THREE.Mesh(spokeGeo, alloyMat);
    spoke.position.set(spokeOffsetX, radius * 0.38, 0);
    spoke.rotation.z = rimStyle === 'deep_dish' ? -0.22 : -0.09; // subtle concave dish!
    if (rimStyle === 'turbine_alloy') {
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

function buildSpoiler(style, width, carbonMat, bodyMat) {
  const group = new THREE.Group();
  const w = width * 0.88;

  if (style === 'street') {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.055, 0.22), bodyMat);
    lip.position.set(0, 0.04, 0);
    lip.rotation.x = -0.18;
    group.add(lip);
    return group;
  }

  if (style === 'stock') {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.045, 0.22), carbonMat);
    blade.position.set(0, 0.12, 0);
    blade.rotation.x = 0.06;
    const strutGeo = new THREE.BoxGeometry(0.045, 0.13, 0.14);
    const l = new THREE.Mesh(strutGeo, carbonMat);
    l.position.set(-w * 0.28, 0.06, 0);
    const r = l.clone();
    r.position.x = w * 0.28;
    group.add(blade, l, r);
    return group;
  }

  // Sculpted GT Wing or Dual Swan-Neck Carbon Wing
  const height = style === 'swan_neck' ? 0.31 : 0.23;
  const wingGeo = new THREE.BoxGeometry(w * 1.05, 0.042, 0.34);
  const wing = new THREE.Mesh(wingGeo, carbonMat);
  wing.position.set(0, height, 0);
  wing.rotation.x = 0.09;
  group.add(wing);

  // Secondary Gurney flap
  const flap = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.025, 0.09), bodyMat);
  flap.position.set(0, height + 0.025, -0.14);
  flap.rotation.x = 0.3;
  group.add(flap);

  const endPlateGeo = new THREE.BoxGeometry(0.036, 0.20, 0.42);
  const leftPlate = new THREE.Mesh(endPlateGeo, bodyMat);
  leftPlate.position.set(-w * 0.525, height - 0.02, 0);
  const rightPlate = leftPlate.clone();
  rightPlate.position.x = w * 0.525;
  group.add(leftPlate, rightPlate);

  const pylonGeo = new THREE.BoxGeometry(0.042, height + 0.06, 0.16);
  const pylonL = new THREE.Mesh(pylonGeo, carbonMat);
  pylonL.position.set(-w * 0.22, height * 0.5, 0.04);
  pylonL.rotation.x = -0.15;
  const pylonR = pylonL.clone();
  pylonR.position.x = w * 0.22;
  group.add(pylonL, pylonR);

  return group;
}

export function buildCarMesh(carDef, custom = {}, isTraffic = false) {
  if (carDef && carDef.bodyStyle === 'xone') {
    return buildNeonXOneMesh(carDef, custom, isTraffic);
  }
  const root = new THREE.Group();
  const textures = getCarTextures();
  const { length: L, width: W, height: H, wheelRadius, wheelWidth } = carDef.dimensions;

  const paintColor = custom.color || carDef.defaultColor;
  const finishInfo = PAINT_FINISHES.find((f) => f.id === (custom.finish || 'metallic')) || PAINT_FINISHES[0];
  const rimStyle = custom.rims || carDef.defaultRims;
  const spoilerStyle = custom.spoiler || carDef.defaultSpoiler;
  const decalStyle = custom.decal || 'none';

  // Premium PBR automotive paint with clearcoat & reflections
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paintColor),
    metalness: finishInfo.metalness,
    roughness: finishInfo.roughness,
    clearcoat: finishInfo.clearcoat,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.45
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    map: textures.carbonMap,
    color: 0x202530,
    metalness: 0.35,
    roughness: 0.28,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x09111d,
    metalness: 0.18,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.8,
    transparent: true,
    opacity: 0.90
  });

  const trimDarkMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e14,
    metalness: 0.25,
    roughness: 0.72,
    side: THREE.DoubleSide
  });

  const grilleMat = new THREE.MeshStandardMaterial({
    map: textures.grilleMap,
    color: 0x1e242e,
    metalness: 0.5,
    roughness: 0.55
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdde5f0,
    metalness: 0.96,
    roughness: 0.12
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x00e5ff,
    emissive: 0x00a8cc,
    emissiveIntensity: 0.95,
    roughness: 0.18
  });

  // Style-aware silhouette heights matching buildLoftedBodyGeometry
  const isMuscle = carDef.bodyStyle === 'titan';
  const isLmp = carDef.bodyStyle === 'lmp1';
  const isHyper = carDef.bodyStyle === 'valkyrie' || carDef.bodyStyle === 'solaris';
  const isForwardCab = isHyper || isLmp;
  const hoodHeight = isMuscle ? 0.68 : isLmp ? 0.46 : isHyper ? 0.50 : 0.56;
  const rearDeckY = isMuscle ? 0.74 : isLmp ? 0.56 : carDef.bodyStyle === 'sovereign' ? 0.69 : 0.67;

  // 1. Sculpted Lofted Main Body
  const bodyGeo = buildLoftedBodyGeometry(carDef.bodyStyle, L, W, H);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = !isTraffic;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);

  // 2. Sculpted Glasshouse Canopy + Roof Cap
  const cabinGeo = buildLoftedCabinGeometry(carDef.bodyStyle, L, W, H);
  const cabinMesh = new THREE.Mesh(cabinGeo, glassMat);
  cabinMesh.castShadow = !isTraffic;
  root.add(cabinMesh);

  // Painted Roof Skin Cap over Glasshouse
  const roofZ = isForwardCab ? -L * 0.02 : -L * 0.08;
  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.50, 0.04, L * 0.22),
    carDef.bodyStyle === 'gt3' ? carbonMat : bodyMat
  );
  roofCap.position.set(0, H * 0.985, roofZ);
  root.add(roofCap);

  // Specialty aero fins / engine louvers
  if (isLmp) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.30, L * 0.34), bodyMat);
    fin.position.set(0, H * 0.80, -L * 0.28);
    root.add(fin);
  } else if (carDef.bodyStyle === 'gt3' || carDef.bodyStyle === 'valkyrie') {
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.46), carbonMat);
    scoop.position.set(0, H * 1.01, roofZ - L * 0.02);
    root.add(scoop);
  } else if (isMuscle) {
    const blower = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.065, 0.88), carbonMat);
    blower.position.set(0, hoodHeight + 0.01, L * 0.22);
    root.add(blower);
  }

  // 3. Wheel Wells, Arches & Dark Liners (front & rear)
  const frontZ = L * 0.31;
  const rearZ = -L * 0.31;
  const wheelX = W * 0.445;

  if (!isTraffic) {
    const archGeo = new THREE.TorusGeometry(wheelRadius * 1.13, 0.048, 8, 20, Math.PI);
    const linerGeo = new THREE.CylinderGeometry(wheelRadius * 1.08, wheelRadius * 1.08, wheelWidth * 1.12, 16, 1, true, 0, Math.PI);
    linerGeo.rotateZ(Math.PI / 2);

    for (const wz of [frontZ, rearZ]) {
      for (const side of [-1, 1]) {
        const arch = new THREE.Mesh(archGeo, carbonMat);
        arch.rotation.y = Math.PI / 2;
        arch.position.set(side * (W * 0.47), wheelRadius * 0.96, wz);
        root.add(arch);

        const liner = new THREE.Mesh(linerGeo, trimDarkMat);
        liner.position.set(side * (W * 0.41), wheelRadius * 0.96, wz);
        root.add(liner);
      }
    }

    // 4. Door Seam Lines & Side Aero Intakes
    const seamGeo = new THREE.BoxGeometry(0.02, 0.34, 0.018);
    const intakeGeo = new THREE.BoxGeometry(0.055, 0.22, 0.48);
    for (const side of [-1, 1]) {
      const seamFront = new THREE.Mesh(seamGeo, trimDarkMat);
      seamFront.position.set(side * (W * 0.46), 0.42, L * 0.14);
      const seamRear = new THREE.Mesh(seamGeo, trimDarkMat);
      seamRear.position.set(side * (W * 0.46), 0.44, -L * 0.15);
      const intake = new THREE.Mesh(intakeGeo, carbonMat);
      intake.position.set(side * (W * 0.455), 0.38, -L * 0.18);
      root.add(seamFront, seamRear, intake);
    }
  }

  // 5. Carbon Side Skirts & Front Splitter + Dive Winglets
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(W * 0.97, 0.055, L * 0.50), carbonMat);
  skirt.position.set(0, 0.14, 0);
  root.add(skirt);

  const splitter = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, 0.048, 0.44), carbonMat);
  splitter.position.set(0, 0.14, L * 0.46);
  root.add(splitter);

  if (!isTraffic) {
    const wingletGeo = new THREE.BoxGeometry(0.035, 0.14, 0.28);
    for (const side of [-1, 1]) {
      const wl = new THREE.Mesh(wingletGeo, carbonMat);
      wl.position.set(side * (W * 0.47), 0.20, L * 0.44);
      root.add(wl);
    }
  }

  // 6. Aggressive Front Honeycomb Grille & Side Air Curtains
  const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.56, 0.17, 0.10), grilleMat);
  grille.position.set(0, 0.27, L * 0.47);
  root.add(grille);

  for (const side of [-1, 1]) {
    const sideIntake = new THREE.Mesh(new THREE.BoxGeometry(W * 0.16, 0.13, 0.10), grilleMat);
    sideIntake.position.set(side * (W * 0.36), 0.27, L * 0.455);
    sideIntake.rotation.y = side * 0.22;
    root.add(sideIntake);
  }

  // 7. Sculpted Aero Mirrors on Stalks
  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.05), carbonMat);
    stalk.position.set(side * (W * 0.42), H * 0.62, L * 0.12);
    stalk.rotation.z = side * 0.24;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.075, 0.13), bodyMat);
    housing.position.set(side * (W * 0.49), H * 0.65, L * 0.11);
    root.add(stalk, housing);
  }

  // 8. Rear Carbon Diffuser with Vertical Fins & Exhausts
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.15, 0.26), carbonMat);
  diffuser.position.set(0, 0.20, -L * 0.47);
  root.add(diffuser);

  if (!isTraffic) {
    const finGeo = new THREE.BoxGeometry(0.03, 0.14, 0.28);
    for (const fx of [-0.36, -0.14, 0.14, 0.36]) {
      const fin = new THREE.Mesh(finGeo, carbonMat);
      fin.position.set(fx, 0.18, -L * 0.48);
      root.add(fin);
    }
  }

  const exhaustFlames = [];
  const exhaustCores = [];
  const exCount = carDef.exhaustCount || 2;
  const exSpacing = exCount === 4 ? [-0.46, -0.32, 0.32, 0.46] : exCount === 3 ? [-0.14, 0, 0.14] : [-0.32, 0.32];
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
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  for (const exX of exSpacing) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.18, 12), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(exX, 0.24, -L * 0.49);
    root.add(pipe);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.86, 10), flameOuterMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(exX, 0.24, -L * 0.50 - 0.42);
    flame.visible = false;
    root.add(flame);
    exhaustFlames.push(flame);

    const core = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.54, 8), flameCoreMat);
    core.rotation.x = -Math.PI / 2;
    core.position.set(exX, 0.24, -L * 0.50 - 0.27);
    core.visible = false;
    root.add(core);
    exhaustCores.push(core);
  }

  const heatShimmerMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const heatShimmer = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.32, 16), heatShimmerMat);
  heatShimmer.position.set(0, 0.26, -L * 0.52 - 0.32);
  heatShimmer.visible = false;
  root.add(heatShimmer);

  let exhaustRoadLight = null;
  if (!isTraffic) {
    exhaustRoadLight = new THREE.PointLight(0x38bdf8, 0, 14, 1.7);
    exhaustRoadLight.position.set(0, 0.44, -L * 0.56 - 0.55);
    root.add(exhaustRoadLight);
  }

  // 9. Multi-Element LED Headlights & Tail Light Blades
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xf0fdff,
    emissive: 0x00e5ff,
    emissiveIntensity: 2.6,
    roughness: 0.1
  });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8f3ff,
    metalness: 0.1,
    roughness: 0.05,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.55
  });

  const headY = isLmp ? 0.31 : isHyper ? 0.35 : 0.40;
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.085, 0.14), lensMat);
    pod.position.set(side * (W * 0.32), headY, L * 0.44);
    pod.rotation.y = side * -0.22;
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.028, 0.06), headMat);
    drl.position.set(side * (W * 0.32), headY - 0.01, L * 0.465);
    drl.rotation.y = side * -0.22;
    const proj = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.06, 10).rotateX(Math.PI / 2), headMat);
    proj.position.set(side * (W * 0.30), headY + 0.01, L * 0.455);
    root.add(pod, drl, proj);
  }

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
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.1, 11.0, 12, 1, true).rotateX(Math.PI / 2), beamMat);
      cone.position.set(side * (W * 0.31), headY, L * 0.48 + 5.5);
      cone.rotation.x = 0.04;
      cone.visible = false;
      root.add(cone);
      headBeamMeshes.push(cone);
    }
    headSpotLight = new THREE.SpotLight(0xdff8ff, 0, 44, Math.PI * 0.24, 0.65, 1.45);
    headSpotLight.position.set(0, headY + 0.15, L * 0.48);
    headSpotLight.target.position.set(0, 0.0, L * 0.48 + 20);
    root.add(headSpotLight, headSpotLight.target);
  }

  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff1e42,
    emissive: 0xd90429,
    emissiveIntensity: 1.8
  });
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, 0.055, 0.07), tailMat);
  tailBar.position.set(0, rearDeckY - 0.11, -L * 0.485);
  root.add(tailBar);

  // 10. Racing Decals
  if (decalStyle === 'twin_stripe') {
    const sGeo = new THREE.BoxGeometry(0.13, 0.018, L * 0.34);
    const s1 = new THREE.Mesh(sGeo, accentMat);
    s1.position.set(-0.14, hoodHeight + 0.02, L * 0.25);
    s1.rotation.x = 0.14;
    const s2 = s1.clone();
    s2.position.x = 0.14;
    root.add(s1, s2);
  } else if (decalStyle === 'side_slash' || decalStyle === 'apex_livery') {
    const slashGeo = new THREE.BoxGeometry(0.028, 0.11, L * 0.54);
    const sl1 = new THREE.Mesh(slashGeo, accentMat);
    sl1.position.set(-W * 0.475, 0.36, 0);
    const sl2 = sl1.clone();
    sl2.position.x = W * 0.475;
    root.add(sl1, sl2);
    if (decalStyle === 'apex_livery') {
      const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.018, L * 0.30), accentMat);
      hoodStripe.position.set(0, hoodHeight + 0.015, L * 0.25);
      hoodStripe.rotation.x = 0.15;
      root.add(hoodStripe);
    }
  }

  // 11. Aerodynamic Spoiler
  if (!isTraffic) {
    const spoiler = buildSpoiler(spoilerStyle, W, carbonMat, bodyMat);
    spoiler.position.set(0, rearDeckY - 0.02, -L * 0.43);
    root.add(spoiler);
  }

  // 12. Four Detailed Wheel Assemblies
  const wheelY = wheelRadius;
  const wheels = [];
  const frontSteerPivots = [];
  const positions = [
    { x: -wheelX, z: frontZ, front: true, left: true },
    { x: wheelX, z: frontZ, front: true, left: false },
    { x: -wheelX, z: rearZ, front: false, left: true },
    { x: wheelX, z: rearZ, front: false, left: false }
  ];

  for (const pos of positions) {
    const pivot = new THREE.Group();
    pivot.position.set(pos.x, wheelY, pos.z);
    const wheelMesh = buildWheelAssembly(wheelRadius, wheelWidth, rimStyle, paintColor, textures, isTraffic);
    if (pos.left) {
      wheelMesh.rotation.y = Math.PI;
    }
    pivot.add(wheelMesh);
    root.add(pivot);
    wheels.push({ mesh: wheelMesh, isLeft: pos.left, radius: wheelRadius });
    if (pos.front) frontSteerPivots.push(pivot);
  }

  let lightsEnabled = true;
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
    setLightsEnabled(enabled) {
      lightsEnabled = !!enabled;
      headMat.emissiveIntensity = lightsEnabled ? 2.8 : 0.25;
      tailMat.emissiveIntensity = lightsEnabled ? 1.8 : 0.25;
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
      headMat.emissiveIntensity = active ? 3.4 : 2.5;
    },
    setBrakeLights(braking) {
      tailMat.emissiveIntensity = braking ? 4.8 : 1.5;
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
