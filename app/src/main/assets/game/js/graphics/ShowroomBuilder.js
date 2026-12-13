import * as THREE from '../../vendor/three.module.min.js';

/**
 * Generates a high-contrast 512x256 studio equirectangular environment map
 * with linear overhead softbox light strips, architectural horizon bounce, and
 * balanced cyan/blue/purple studio accents for automotive clearcoat reflections.
 */
export function createStudioEnvTexture(renderer) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#0a101d');
  grad.addColorStop(0.32, '#142034');
  grad.addColorStop(0.49, '#2b3f5e');
  grad.addColorStop(0.51, '#0b101b');
  grad.addColorStop(1.0, '#04070c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Crisp linear studio softbox strips for natural metallic & clearcoat streaks
  ctx.fillStyle = 'rgba(242, 250, 255, 0.95)';
  ctx.fillRect(36, 18, 195, 16);
  ctx.fillRect(280, 18, 195, 16);
  ctx.fillStyle = 'rgba(205, 236, 255, 0.72)';
  ctx.fillRect(110, 44, 292, 9);

  // Controlled cyan, electric-blue & purple lateral architectural light coves
  const cyanGrad = ctx.createLinearGradient(0, 76, 230, 76);
  cyanGrad.addColorStop(0, 'rgba(0, 229, 255, 0.88)');
  cyanGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.55)');
  cyanGrad.addColorStop(1, 'rgba(0, 229, 255, 0.12)');
  ctx.fillStyle = cyanGrad;
  ctx.fillRect(14, 72, 215, 11);

  const purpGrad = ctx.createLinearGradient(280, 76, 500, 76);
  purpGrad.addColorStop(0, 'rgba(139, 92, 246, 0.12)');
  purpGrad.addColorStop(0.45, 'rgba(59, 130, 246, 0.55)');
  purpGrad.addColorStop(1, 'rgba(157, 78, 221, 0.88)');
  ctx.fillStyle = purpGrad;
  ctx.fillRect(282, 72, 215, 11);

  // Subtle architectural glass-wall horizon line
  ctx.fillStyle = 'rgba(165, 212, 255, 0.34)';
  ctx.fillRect(0, 123, 512, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromEquirectangular(tex);
  tex.dispose();
  pmrem.dispose();
  return envRT.texture;
}

function createMarbleFloorTextures() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Deep reflective black marble base
  const baseGrad = ctx.createLinearGradient(0, 0, 512, 512);
  baseGrad.addColorStop(0, '#090d14');
  baseGrad.addColorStop(0.5, '#0d131d');
  baseGrad.addColorStop(1, '#080c12');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Organic silver-slate marble mineral veins
  for (let v = 0; v < 24; v++) {
    ctx.beginPath();
    let vx = (v * 53) % 512;
    let vy = 0;
    ctx.moveTo(vx, vy);
    ctx.strokeStyle = v % 3 === 0 ? 'rgba(148, 175, 210, 0.12)' : 'rgba(90, 115, 150, 0.08)';
    ctx.lineWidth = v % 4 === 0 ? 2.2 : 1.0;
    for (let step = 0; step < 12; step++) {
      vx += (Math.sin(v * 2.1 + step * 1.4) * 28) + 14;
      vy += 512 / 12;
      ctx.lineTo(vx, vy);
    }
    ctx.stroke();
  }

  // Subtle large-format luxury architectural slab seams
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.075)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(9, 9);
  map.colorSpace = THREE.SRGBColorSpace;

  // Soft contact shadow directly underneath car
  const sc = document.createElement('canvas');
  sc.width = 256;
  sc.height = 256;
  const sctx = sc.getContext('2d');
  const sg = sctx.createRadialGradient(128, 128, 16, 128, 128, 124);
  sg.addColorStop(0, 'rgba(0, 0, 0, 0.90)');
  sg.addColorStop(0.5, 'rgba(0, 0, 0, 0.48)');
  sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 256, 256);
  const shadowTex = new THREE.CanvasTexture(sc);
  shadowTex.colorSpace = THREE.SRGBColorSpace;

  return { floorMap: map, shadowTex };
}

export function buildShowroomScene(scene, envTexture, graphicsProfile = null) {
  const shadows = graphicsProfile ? graphicsProfile.shadows : true;
  const shadowSize = graphicsProfile ? graphicsProfile.shadowMapSize : 1024;
  const detail = graphicsProfile ? graphicsProfile.envDetail : 1.0;

  scene.background = new THREE.Color(0x090f1b);
  scene.fog = new THREE.FogExp2(0x0a111f, 0.014);
  scene.environment = envTexture;

  const group = new THREE.Group();
  const { floorMap, shadowTex } = createMarbleFloorTextures();

  // 1. Premium Reflective Black Marble Showroom Floor
  const floorGeo = new THREE.CircleGeometry(42, 72);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshPhysicalMaterial({
    map: floorMap,
    color: 0x161f2e,
    metalness: 0.52,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.38
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = true;
  group.add(floor);

  // 2. Luxury Multi-Tier Illuminated Circular Turntable Platform
  const outerBezel = new THREE.Mesh(
    new THREE.CylinderGeometry(4.25, 4.65, 0.075, 64),
    new THREE.MeshStandardMaterial({ color: 0x1e2839, metalness: 0.88, roughness: 0.2 })
  );
  outerBezel.position.y = 0.038;
  outerBezel.receiveShadow = true;
  group.add(outerBezel);

  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(3.65, 3.85, 0.14, 64),
    new THREE.MeshPhysicalMaterial({
      map: floorMap,
      color: 0x131a27,
      metalness: 0.65,
      roughness: 0.11,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.4
    })
  );
  plinth.position.y = 0.07;
  plinth.receiveShadow = true;
  group.add(plinth);

  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.25, 5.55),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.85 })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.144;
  group.add(contactShadow);

  // Concentric Cyan, Blue & Purple Illuminated Rings
  const cyanHalo = new THREE.Mesh(
    new THREE.TorusGeometry(3.72, 0.032, 12, 72),
    new THREE.MeshBasicMaterial({ color: 0x00e5ff })
  );
  cyanHalo.rotation.x = Math.PI / 2;
  cyanHalo.position.y = 0.142;
  group.add(cyanHalo);

  const blueHalo = new THREE.Mesh(
    new THREE.TorusGeometry(4.55, 0.022, 10, 72),
    new THREE.MeshBasicMaterial({ color: 0x3b82f6 })
  );
  blueHalo.rotation.x = Math.PI / 2;
  blueHalo.position.y = 0.04;
  group.add(blueHalo);

  const purpleOuter = new THREE.Mesh(
    new THREE.TorusGeometry(7.8, 0.03, 10, 72),
    new THREE.MeshBasicMaterial({ color: 0x9d4edd })
  );
  purpleOuter.rotation.x = Math.PI / 2;
  purpleOuter.position.y = 0.022;
  group.add(purpleOuter);

  const tickCount = 32;
  const tickInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.055, 0.015, 0.22),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    tickCount
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < tickCount; i++) {
    const a = (i / tickCount) * Math.PI * 2;
    dummy.position.set(Math.sin(a) * 5.05, 0.018, Math.cos(a) * 5.05);
    dummy.rotation.set(0, a, 0);
    dummy.updateMatrix();
    tickInst.setMatrixAt(i, dummy.matrix);
  }
  group.add(tickInst);

  // 3. Large Glass Curtain Walls & Exterior Architectural Depth Skyline
  const glassCurtain = new THREE.Mesh(
    new THREE.CylinderGeometry(23.5, 23.5, 11.5, 48, 1, true),
    new THREE.MeshPhysicalMaterial({
      color: 0x102038,
      metalness: 0.25,
      roughness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.38,
      side: THREE.BackSide
    })
  );
  glassCurtain.position.y = 5.75;
  group.add(glassCurtain);

  // Exterior twilight skyline towers visible beyond glass walls for rich showroom depth
  const extCount = detail < 0.7 ? 10 : 18;
  const extTowerInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x121d33, metalness: 0.5, roughness: 0.55 }),
    extCount
  );
  const extGlowInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.02, 0.28, 1.02),
    new THREE.MeshBasicMaterial({ color: 0x00c8ff }),
    extCount
  );
  for (let i = 0; i < extCount; i++) {
    const ang = (i / extCount) * Math.PI * 2 + 0.14;
    const rad = 29 + (i % 3) * 4.5;
    const h = 14 + ((i * 7) % 18);
    const w = 3.2 + (i % 3) * 1.4;
    dummy.position.set(Math.sin(ang) * rad, h * 0.5 - 1, Math.cos(ang) * rad);
    dummy.rotation.set(0, ang, 0);
    dummy.scale.set(w, h, w);
    dummy.updateMatrix();
    extTowerInst.setMatrixAt(i, dummy.matrix);

    dummy.position.y = h - 2.2;
    dummy.scale.set(w, 0.85, w);
    dummy.updateMatrix();
    extGlowInst.setMatrixAt(i, dummy.matrix);
  }
  group.add(extTowerInst, extGlowInst);

  // Perimeter Steel Mullions, Structural Columns & Mezzanine Ring
  const pillarCount = detail < 0.7 ? 8 : 16;
  const pillarInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.55, 11.8, 0.95),
    new THREE.MeshStandardMaterial({ color: 0x182334, metalness: 0.82, roughness: 0.28 }),
    pillarCount
  );
  const finGeo = new THREE.BoxGeometry(0.06, 8.2, 0.12);
  const cyanFinMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
  const blueFinMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
  const purpFinMat = new THREE.MeshBasicMaterial({ color: 0x9d4edd });

  for (let i = 0; i < pillarCount; i++) {
    const ang = (i / pillarCount) * Math.PI * 2;
    const r = 22.8;
    dummy.position.set(Math.sin(ang) * r, 5.9, Math.cos(ang) * r);
    dummy.rotation.set(0, ang, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pillarInst.setMatrixAt(i, dummy.matrix);

    const fMat = i % 3 === 0 ? cyanFinMat : i % 3 === 1 ? blueFinMat : purpFinMat;
    const fin = new THREE.Mesh(finGeo, fMat);
    fin.position.set(Math.sin(ang) * (r - 0.52), 4.6, Math.cos(ang) * (r - 0.52));
    fin.rotation.y = ang;
    group.add(fin);
  }
  group.add(pillarInst);

  const mezzanineBeam = new THREE.Mesh(
    new THREE.TorusGeometry(22.4, 0.24, 10, 64),
    new THREE.MeshStandardMaterial({ color: 0x1c273a, metalness: 0.85, roughness: 0.26 })
  );
  mezzanineBeam.rotation.x = Math.PI / 2;
  mezzanineBeam.position.y = 8.4;
  group.add(mezzanineBeam);

  // 4. Overhead Ceiling Light Strips, Coffer Rings & Studio Softboxes
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x1a2436, metalness: 0.88, roughness: 0.26 });
  const outerTruss = new THREE.Mesh(new THREE.TorusGeometry(8.2, 0.14, 10, 64), trussMat);
  outerTruss.rotation.x = Math.PI / 2;
  outerTruss.position.y = 6.2;
  group.add(outerTruss);

  const innerLightRing = new THREE.Mesh(
    new THREE.TorusGeometry(4.6, 0.055, 10, 64),
    new THREE.MeshBasicMaterial({ color: 0xe6f7ff })
  );
  innerLightRing.rotation.x = Math.PI / 2;
  innerLightRing.position.y = 5.4;
  group.add(innerLightRing);

  // Linear Ceiling Light Strips radiating across architectural ceiling canopy
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xecf8ff });
  const stripGeo = new THREE.BoxGeometry(0.18, 0.05, 8.6);
  const stripCount = detail < 0.7 ? 6 : 10;
  for (let i = 0; i < stripCount; i++) {
    const a = (i / stripCount) * Math.PI * 2;
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.position.set(Math.sin(a) * 10.5, 7.6, Math.cos(a) * 10.5);
    strip.rotation.y = a;
    group.add(strip);
  }

  // 4 overhead studio softboxes for crisp automotive body & canopy reflections
  const softboxMat = new THREE.MeshBasicMaterial({ color: 0xdff5ff, side: THREE.DoubleSide });
  const softboxGeo = new THREE.PlaneGeometry(6.2, 1.25);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const sb = new THREE.Mesh(softboxGeo, softboxMat);
    sb.position.set(Math.sin(a) * 5.6, 5.5, Math.cos(a) * 5.6);
    sb.lookAt(0, 0.75, 0);
    group.add(sb);
  }

  // 5. Realistic Multi-Point Studio PBR Lighting Rig
  const hemi = new THREE.HemisphereLight(0xcbe8ff, 0x101828, 1.15);
  group.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xf8fbff, 2.15);
  keyLight.position.set(6.5, 10.0, 7.5);
  if (shadows) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.camera.left = -5.5;
    keyLight.shadow.camera.right = 5.5;
    keyLight.shadow.camera.top = 5.5;
    keyLight.shadow.camera.bottom = -5.5;
    keyLight.shadow.bias = -0.0005;
  }
  group.add(keyLight);

  // Dual cinematic spotlights framing the vehicle front-3/4 & rear-3/4
  const spotFront = new THREE.SpotLight(0xf0f9ff, 44, 24, Math.PI * 0.27, 0.58, 1.35);
  spotFront.position.set(-2.5, 7.4, 3.8);
  spotFront.target.position.set(0, 0.55, 0.4);
  group.add(spotFront, spotFront.target);

  const spotRear = new THREE.SpotLight(0xdbeafe, 32, 22, Math.PI * 0.28, 0.62, 1.4);
  spotRear.position.set(3.2, 6.8, -4.4);
  spotRear.target.position.set(0, 0.55, -0.4);
  group.add(spotRear, spotRear.target);

  // Balanced cyan, electric-blue & purple architectural rim lights
  const cyanRim = new THREE.PointLight(0x00e5ff, 6.8, 19);
  cyanRim.position.set(-6.0, 2.3, -3.5);
  group.add(cyanRim);

  const purpleRim = new THREE.PointLight(0x9d4edd, 5.6, 19);
  purpleRim.position.set(6.0, 2.2, -3.5);
  group.add(purpleRim);

  const frontFill = new THREE.PointLight(0xe0f2fe, 3.4, 17);
  frontFill.position.set(0, 1.7, 6.8);
  group.add(frontFill);

  scene.add(group);
  return { group };
}
