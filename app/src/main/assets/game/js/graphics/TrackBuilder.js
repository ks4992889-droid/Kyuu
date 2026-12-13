import * as THREE from '../../vendor/three.module.min.js';
import { resolveEnvironmentLighting } from '../data/weather.js';

const SAMPLES = 460;

function createRoadTexture(track, env) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Asphalt base
  ctx.fillStyle = track.asphaltColor;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt aggregate grain
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 20 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Wet puddle reflection streaks in rain or naturally wet city/tunnel roads
  if (env.isRain || track.environmentType === 'city' || track.environmentType === 'tunnel') {
    const count = env.isRain ? 22 : 10;
    for (let i = 0; i < count; i++) {
      const px = 48 + Math.random() * 416;
      const py = Math.random() * 512;
      const pw = 18 + Math.random() * 48;
      const ph = 42 + Math.random() * 96;
      const g = ctx.createRadialGradient(px, py, 2, px, py, ph * 0.5);
      g.addColorStop(0, env.isRain ? 'rgba(110, 175, 255, 0.16)' : 'rgba(60, 130, 220, 0.09)');
      g.addColorStop(1, 'rgba(6, 10, 18, 0.0)');
      ctx.fillStyle = g;
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(pw / ph, 1);
      ctx.beginPath();
      ctx.arc(0, 0, ph * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Rumble curbs on far edges
  const curbW = 24;
  const isCircuit = track.environmentType === 'circuit';
  for (let y = 0; y < 512; y += 64) {
    const altColor = isCircuit ? '#ef4444' : track.accentPrimary;
    ctx.fillStyle = (y / 64) % 2 === 0 ? altColor : '#f1f5f9';
    ctx.fillRect(0, y, curbW, 64);
    ctx.fillRect(512 - curbW, y, curbW, 64);
  }

  // Solid edge lines
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(32, 0, 7, 512);
  ctx.fillRect(512 - 39, 0, 7, 512);

  // Dashed lane dividers (3 lanes total)
  ctx.fillStyle = isCircuit ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.5)';
  for (let y = 20; y < 512; y += 96) {
    ctx.fillRect(174, y, 6, 48);
    ctx.fillRect(332, y, 6, 48);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSkyDome(env) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, env.skyTop);
  g.addColorStop(0.58, env.skyBottom);
  g.addColorStop(1, env.fogColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);

  if (env.effectiveTime === 'night' && !env.isRain) {
    for (let i = 0; i < 48; i++) {
      const x = Math.random() * 64;
      const y = Math.random() * 110;
      const alpha = 0.25 + Math.random() * 0.55;
      ctx.fillStyle = `rgba(226, 238, 255, ${alpha.toFixed(2)})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.SphereGeometry(1150, 24, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
  );
}

function inRange(t, ranges) {
  for (const r of ranges) {
    if (t >= r.startT && t <= r.endT) return true;
  }
  return false;
}

export class TrackWorld {
  constructor(trackDef) {
    this.def = trackDef;
    this.samples = [];
    this.ramps = [];
    this.totalLength = 0;
    this.group = new THREE.Group();
    this.envLighting = resolveEnvironmentLighting(trackDef, 'auto', 'clear');
    this.buildSpline();
  }

  buildSpline() {
    const pts = this.def.controlPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.45);
    const upVec = new THREE.Vector3(0, 1, 0);

    let accumS = 0;
    let prevPos = curve.getPointAt(0);

    for (let i = 0; i < SAMPLES; i++) {
      const t = i / SAMPLES;
      const pos = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tangent, upVec).normalize();
      const up = new THREE.Vector3().crossVectors(right, tangent).normalize();

      if (i > 0) accumS += pos.distanceTo(prevPos);
      prevPos = pos.clone();

      this.samples.push({
        t,
        s: accumS,
        pos,
        tangent,
        right,
        up,
        halfWidth: this.def.roadHalfWidth,
        isTunnel: inRange(t, this.def.tunnels || []),
        isBridge: inRange(t, this.def.bridges || [])
      });
    }

    this.totalLength = accumS + this.samples[0].pos.distanceTo(this.samples[SAMPLES - 1].pos);

    for (const r of this.def.ramps || []) {
      const idx = Math.floor(r.t * SAMPLES) % SAMPLES;
      const sample = this.samples[idx];
      this.ramps.push({
        ...r,
        sCenter: sample.s,
        width: 5.4,
        sampleIndex: idx
      });
    }
  }

  getSample(idx) {
    const n = this.samples.length;
    return this.samples[((idx % n) + n) % n];
  }

  getRampHeightAt(s, lateralOffset) {
    let bestH = 0;
    let bestSlope = 0;
    for (const r of this.ramps) {
      let ds = s - r.sCenter;
      if (ds > this.totalLength * 0.5) ds -= this.totalLength;
      if (ds < -this.totalLength * 0.5) ds += this.totalLength;

      const halfL = r.length * 0.5;
      if (ds >= -halfL && ds <= halfL && Math.abs(lateralOffset - r.offset) <= r.width * 0.5) {
        const u = (ds + halfL) / r.length;
        const h = Math.pow(u, 1.35) * r.height;
        const slope = (1.35 * Math.pow(Math.max(0.05, u), 0.35) * r.height) / r.length;
        if (h > bestH) {
          bestH = h;
          bestSlope = slope;
        }
      }
    }
    return { height: bestH, slope: bestSlope };
  }

  projectToTrack(worldPos, hintIndex = -1) {
    const n = this.samples.length;
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIndex >= 0) {
      for (let k = -24; k <= 24; k++) {
        const idx = ((hintIndex + k) % n + n) % n;
        const dSq = worldPos.distanceToSquared(this.samples[idx].pos);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
    }

    if (bestDistSq > 1600 || hintIndex < 0) {
      bestDistSq = Infinity;
      for (let i = 0; i < n; i++) {
        const dSq = worldPos.distanceToSquared(this.samples[i].pos);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
    }

    const prev = this.getSample(bestIdx - 1);
    const curr = this.getSample(bestIdx);
    const next = this.getSample(bestIdx + 1);

    const toWorld = new THREE.Vector3().subVectors(worldPos, curr.pos);
    const dotNext = toWorld.dot(curr.tangent);

    const segA = dotNext >= 0 ? curr : prev;
    const segB = dotNext >= 0 ? next : curr;
    const segVec = new THREE.Vector3().subVectors(segB.pos, segA.pos);
    const segLenSq = Math.max(0.0001, segVec.lengthSq());
    const alpha = Math.max(0, Math.min(1, new THREE.Vector3().subVectors(worldPos, segA.pos).dot(segVec) / segLenSq));

    const centerPos = new THREE.Vector3().lerpVectors(segA.pos, segB.pos, alpha);
    const tangent = new THREE.Vector3().lerpVectors(segA.tangent, segB.tangent, alpha).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(right, tangent).normalize();

    const rel = new THREE.Vector3().subVectors(worldPos, centerPos);
    const lateralOffset = rel.dot(right);

    let segS = segB.s - segA.s;
    if (segS < 0) segS += this.totalLength;
    const s = (segA.s + segS * alpha) % this.totalLength;

    const rampInfo = this.getRampHeightAt(s, lateralOffset);

    return {
      index: dotNext >= 0 ? bestIdx : ((bestIdx - 1 + n) % n),
      s,
      centerPos,
      roadY: centerPos.y + rampInfo.height,
      baseRoadY: centerPos.y,
      rampHeight: rampInfo.height,
      rampSlope: rampInfo.slope,
      lateralOffset,
      halfWidth: this.def.roadHalfWidth,
      tangent,
      right,
      up,
      isTunnel: segA.isTunnel || segB.isTunnel,
      isBridge: segA.isBridge || segB.isBridge
    };
  }

  getPointAtS(sTarget, lateralOffset = 0) {
    const s = ((sTarget % this.totalLength) + this.totalLength) % this.totalLength;
    const n = this.samples.length;
    let i = Math.floor((s / this.totalLength) * n) % n;
    while (this.samples[(i + 1) % n].s < s && i < n - 1) i++;
    const a = this.getSample(i);
    const b = this.getSample(i + 1);
    let span = b.s - a.s;
    if (span <= 0) span += this.totalLength;
    let ds = s - a.s;
    if (ds < 0) ds += this.totalLength;
    const alpha = Math.max(0, Math.min(1, ds / span));
    const pos = new THREE.Vector3().lerpVectors(a.pos, b.pos, alpha);
    const tangent = new THREE.Vector3().lerpVectors(a.tangent, b.tangent, alpha).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 1, 0)).normalize();
    pos.addScaledVector(right, lateralOffset);
    return { pos, tangent, right };
  }

  buildScene(scene, envTexture, graphicsProfile, timeMode = 'auto', weatherMode = 'clear') {
    const env = resolveEnvironmentLighting(this.def, timeMode, weatherMode);
    this.envLighting = env;

    scene.background = new THREE.Color(env.fogColor);
    scene.fog = new THREE.FogExp2(env.fogColor, env.fogDensity);
    scene.environment = envTexture;

    this.group.add(createSkyDome(env));

    // Coherent PBR Lighting: Hemisphere fill + Directional Sun/Moon
    const hemi = new THREE.HemisphereLight(env.skyLightColor, env.groundLightColor, env.ambientIntensity);
    this.group.add(hemi);

    const sun = new THREE.DirectionalLight(env.sunColor, env.sunIntensity);
    sun.position.set(env.sunPosition[0], env.sunPosition[1], env.sunPosition[2]);
    if (graphicsProfile.shadows) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(graphicsProfile.shadowMapSize, graphicsProfile.shadowMapSize);
      sun.shadow.camera.near = 20;
      sun.shadow.camera.far = 750;
      const d = 180;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
    }
    this.group.add(sun);

    this.buildRoadAndBarriers(env);
    this.buildRampsAndStartGantry();
    this.buildTunnelsAndBridges(env);
    this.buildGroundAndScenery(graphicsProfile.envDetail, env);

    scene.add(this.group);
  }

  buildRoadAndBarriers(env) {
    const n = this.samples.length;
    const halfW = this.def.roadHalfWidth;
    const wallOffset = halfW + 0.35;
    const wallHeight = 1.15;

    const roadPositions = [];
    const roadNormals = [];
    const roadUvs = [];
    const roadIndices = [];

    const wallPositions = [];
    const wallNormals = [];
    const wallIndices = [];

    const stripPositions = [];
    const stripIndices = [];

    for (let i = 0; i <= n; i++) {
      const s = this.getSample(i);
      const leftPt = s.pos.clone().addScaledVector(s.right, -halfW);
      const rightPt = s.pos.clone().addScaledVector(s.right, halfW);

      roadPositions.push(leftPt.x, leftPt.y, leftPt.z, rightPt.x, rightPt.y, rightPt.z);
      roadNormals.push(0, 1, 0, 0, 1, 0);
      const vCoord = (i / n) * 145;
      roadUvs.push(0, vCoord, 1, vCoord);

      if (i < n) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        roadIndices.push(a, b, c, b, d, c);
      }

      const wlBase = s.pos.clone().addScaledVector(s.right, -wallOffset);
      const wrBase = s.pos.clone().addScaledVector(s.right, wallOffset);

      wallPositions.push(
        wlBase.x, wlBase.y - 0.3, wlBase.z,
        wlBase.x, wlBase.y + wallHeight, wlBase.z,
        wrBase.x, wrBase.y - 0.3, wrBase.z,
        wrBase.x, wrBase.y + wallHeight, wrBase.z
      );
      wallNormals.push(s.right.x, 0, s.right.z, s.right.x, 0, s.right.z, -s.right.x, 0, -s.right.z, -s.right.x, 0, -s.right.z);

      stripPositions.push(
        wlBase.x, wlBase.y + wallHeight + 0.02, wlBase.z,
        wlBase.x, wlBase.y + wallHeight + 0.16, wlBase.z,
        wrBase.x, wrBase.y + wallHeight + 0.02, wrBase.z,
        wrBase.x, wrBase.y + wallHeight + 0.16, wrBase.z
      );

      if (i < n) {
        const base = i * 4;
        const nextBase = (i + 1) * 4;
        wallIndices.push(base, nextBase, base + 1, base + 1, nextBase, nextBase + 1);
        wallIndices.push(base + 2, base + 3, nextBase + 2, base + 3, nextBase + 3, nextBase + 2);

        stripIndices.push(base, nextBase, base + 1, base + 1, nextBase, nextBase + 1);
        stripIndices.push(base + 2, base + 3, nextBase + 2, base + 3, nextBase + 3, nextBase + 2);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
    roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNormals, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
    roadGeo.setIndex(roadIndices);

    const roadMat = new THREE.MeshStandardMaterial({
      map: createRoadTexture(this.def, env),
      roughness: env.asphaltRoughness,
      metalness: env.asphaltMetalness,
      envMapIntensity: env.envMapIntensity
    });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    this.group.add(roadMesh);

    const wallGeo = new THREE.BufferGeometry();
    wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallPositions, 3));
    wallGeo.setAttribute('normal', new THREE.Float32BufferAttribute(wallNormals, 3));
    wallGeo.setIndex(wallIndices);
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x262e3d,
      roughness: env.isRain ? 0.25 : 0.45,
      metalness: 0.65,
      side: THREE.DoubleSide
    });
    this.group.add(new THREE.Mesh(wallGeo, wallMat));

    const stripGeo = new THREE.BufferGeometry();
    stripGeo.setAttribute('position', new THREE.Float32BufferAttribute(stripPositions, 3));
    stripGeo.setIndex(stripIndices);
    const stripMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.def.accentPrimary),
      side: THREE.DoubleSide
    });
    this.group.add(new THREE.Mesh(stripGeo, stripMat));
  }

  buildRampsAndStartGantry() {
    const s0 = this.getSample(0);
    const gantry = new THREE.Group();
    gantry.position.copy(s0.pos);
    gantry.lookAt(s0.pos.clone().add(s0.tangent));

    const postGeo = new THREE.BoxGeometry(1.15, 9.6, 1.15);
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x161b26, metalness: 0.72, roughness: 0.28 });
    const postL = new THREE.Mesh(postGeo, darkMat);
    postL.position.set(-this.def.roadHalfWidth - 0.85, 4.7, 0);
    const postR = postL.clone();
    postR.position.x = this.def.roadHalfWidth + 0.85;
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(this.def.roadHalfWidth * 2 + 2.9, 1.9, 1.35), darkMat);
    crossBar.position.set(0, 9.2, 0);

    const neonTrim = new THREE.Mesh(
      new THREE.BoxGeometry(this.def.roadHalfWidth * 2 + 2.3, 0.28, 1.44),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(this.def.accentPrimary) })
    );
    neonTrim.position.set(0, 8.32, 0);

    // Racing start light pods on gantry
    const podMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.def.accentSecondary) });
    for (let k = -2; k <= 2; k++) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 12).rotateX(Math.PI / 2), podMat);
      pod.position.set(k * 1.4, 9.2, 0.72);
      gantry.add(pod);
    }

    // Start line stripe across asphalt
    const startLine = new THREE.Mesh(
      new THREE.PlaneGeometry(this.def.roadHalfWidth * 1.92, 1.4).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );
    startLine.position.set(0, 0.03, 0);
    gantry.add(postL, postR, crossBar, neonTrim, startLine);
    this.group.add(gantry);

    const rampMat = new THREE.MeshStandardMaterial({ color: 0x1b2333, metalness: 0.55, roughness: 0.3 });
    const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.def.accentSecondary) });

    for (const r of this.ramps) {
      const s = this.getSample(r.sampleIndex);
      const rg = new THREE.Group();
      rg.position.copy(s.pos).addScaledVector(s.right, r.offset);
      rg.lookAt(s.pos.clone().add(s.tangent).addScaledVector(s.right, r.offset));

      const shape = new THREE.Shape();
      shape.moveTo(-r.length * 0.5, 0);
      shape.lineTo(r.length * 0.5, 0);
      shape.lineTo(r.length * 0.5, r.height);
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, { depth: r.width, bevelEnabled: false });
      geo.translate(0, 0, -r.width * 0.5);
      geo.rotateY(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, rampMat);
      rg.add(mesh);

      const railL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, r.length), glowMat);
      railL.position.set(-r.width * 0.48, r.height * 0.5 + 0.1, 0);
      railL.rotation.x = -Math.atan2(r.height, r.length);
      const railR = railL.clone();
      railR.position.x = r.width * 0.48;
      rg.add(railL, railR);

      this.group.add(rg);
    }
  }

  buildTunnelsAndBridges(env) {
    const n = this.samples.length;
    const isFuturisticTunnel = this.def.environmentType === 'tunnel';
    const archGeo = new THREE.BoxGeometry(this.def.roadHalfWidth * 2 + 2.4, 0.9, 5.2);
    const archMat = new THREE.MeshStandardMaterial({
      color: isFuturisticTunnel ? 0x141d30 : 0x111724,
      metalness: 0.62,
      roughness: env.isRain ? 0.35 : 0.48
    });
    const pillarGeo = new THREE.BoxGeometry(1.1, 8.2, 5.2);
    const lightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.def.accentPrimary) });
    const secLightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.def.accentSecondary) });
    const deckGeo = new THREE.BoxGeometry(this.def.roadHalfWidth * 2 + 2.2, 1.1, 5.4);
    const pylonGeo = new THREE.BoxGeometry(1.4, 24, 1.4);

    for (let i = 0; i < n; i += 2) {
      const s = this.getSample(i);
      if (s.isTunnel) {
        const tg = new THREE.Group();
        tg.position.copy(s.pos);
        tg.lookAt(s.pos.clone().add(s.tangent));

        const roof = new THREE.Mesh(archGeo, archMat);
        roof.position.set(0, 8.2, 0);
        const pL = new THREE.Mesh(pillarGeo, archMat);
        pL.position.set(-this.def.roadHalfWidth - 0.85, 4.1, 0);
        const pR = pL.clone();
        pR.position.x = this.def.roadHalfWidth + 0.85;
        tg.add(roof, pL, pR);

        if (isFuturisticTunnel) {
          // Chamfered architectural ceiling ribs & dual sidewall speed-light strips
          const sideStripGeo = new THREE.BoxGeometry(0.18, 0.22, 5.2);
          const sL = new THREE.Mesh(sideStripGeo, i % 4 === 0 ? lightMat : secLightMat);
          sL.position.set(-this.def.roadHalfWidth - 0.25, 3.2, 0);
          const sR = new THREE.Mesh(sideStripGeo, i % 4 === 0 ? lightMat : secLightMat);
          sR.position.set(this.def.roadHalfWidth + 0.25, 3.2, 0);
          tg.add(sL, sR);

          if (i % 6 === 0) {
            const ceilStrip = new THREE.Mesh(new THREE.BoxGeometry(this.def.roadHalfWidth * 1.65, 0.2, 0.65), lightMat);
            ceilStrip.position.set(0, 7.62, 0);
            const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.4, 0.55), secLightMat);
            wingL.position.set(-this.def.roadHalfWidth * 0.84, 6.2, 0);
            wingL.rotation.z = -0.35;
            const wingR = wingL.clone();
            wingR.position.x = this.def.roadHalfWidth * 0.84;
            wingR.rotation.z = 0.35;
            tg.add(ceilStrip, wingL, wingR);
          }
        } else if (i % 6 === 0) {
          const strip = new THREE.Mesh(new THREE.BoxGeometry(this.def.roadHalfWidth * 1.4, 0.18, 0.8), lightMat);
          strip.position.set(0, 7.65, 0);
          tg.add(strip);
        }
        this.group.add(tg);
      } else if (s.isBridge) {
        const bg = new THREE.Group();
        bg.position.copy(s.pos);
        bg.lookAt(s.pos.clone().add(s.tangent));

        const under = new THREE.Mesh(deckGeo, archMat);
        under.position.set(0, -0.65, 0);
        bg.add(under);

        if (i % 14 === 0) {
          const colL = new THREE.Mesh(pylonGeo, archMat);
          colL.position.set(-this.def.roadHalfWidth - 0.4, -12, 0);
          const colR = colL.clone();
          colR.position.x = this.def.roadHalfWidth + 0.4;
          bg.add(colL, colR);

          // Upper cable-stayed arch tower on key bridges
          const towerL = new THREE.Mesh(new THREE.BoxGeometry(0.75, 13, 0.85), archMat);
          towerL.position.set(-this.def.roadHalfWidth - 0.5, 6.5, 0);
          const towerR = towerL.clone();
          towerR.position.x = this.def.roadHalfWidth + 0.5;
          const topBeam = new THREE.Mesh(new THREE.BoxGeometry(this.def.roadHalfWidth * 2 + 1.6, 0.55, 0.65), lightMat);
          topBeam.position.set(0, 12.6, 0);
          bg.add(towerL, towerR, topBeam);
        }
        this.group.add(bg);
      }
    }
  }

  buildGroundAndScenery(detailScale, env) {
    const type = this.def.environmentType;
    const isDay = env.effectiveTime === 'day';
    const groundColor =
      type === 'city' ? (isDay ? 0x1b2434 : 0x070a12)
        : type === 'mountain' ? (isDay ? 0x2c4230 : 0x1a261f)
          : type === 'circuit' ? (isDay ? 0x1f3626 : 0x0b1612)
            : type === 'tunnel' ? 0x070b14
              : 0x162436;

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(2500, 2500),
      new THREE.MeshStandardMaterial({
        color: groundColor,
        roughness: env.isRain ? 0.45 : 0.88,
        metalness: env.isRain ? 0.25 : 0.08
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(220, -5.5, -120);
    ground.receiveShadow = true;
    this.group.add(ground);

    if (type === 'coastal') {
      const ocean = new THREE.Mesh(
        new THREE.PlaneGeometry(2400, 1400),
        new THREE.MeshStandardMaterial({
          color: isDay ? 0x0284c7 : 0x0a3d62,
          metalness: 0.78,
          roughness: 0.14
        })
      );
      ocean.rotation.x = -Math.PI / 2;
      ocean.position.set(250, -1.6, -540);
      this.group.add(ocean);
    }

    // Trackside Streetlights (Instanced)
    const step = detailScale < 0.7 ? 12 : 7;
    const polePositions = [];
    for (let i = 0; i < this.samples.length; i += step) {
      const s = this.getSample(i);
      if (s.isTunnel) continue;
      const side = (i / step) % 2 === 0 ? 1 : -1;
      const p = s.pos.clone().addScaledVector(s.right, side * (this.def.roadHalfWidth + 2.2));
      polePositions.push({ p, tangent: s.tangent, side });
    }

    if (polePositions.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.14, 0.18, 7.2, 6);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x2f3b4f, metalness: 0.7, roughness: 0.35 });
      const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, polePositions.length);
      const lampGeo = new THREE.BoxGeometry(1.45, 0.2, 0.5);
      const lampMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(env.effectiveTime === 'day' && !env.isRain ? '#cbd5e1' : this.def.accentPrimary)
      });
      const lampInst = new THREE.InstancedMesh(lampGeo, lampMat, polePositions.length);

      const dummy = new THREE.Object3D();
      polePositions.forEach((item, idx) => {
        dummy.position.set(item.p.x, item.p.y + 3.6, item.p.z);
        dummy.rotation.set(0, Math.atan2(item.tangent.x, item.tangent.z), 0);
        dummy.updateMatrix();
        poleInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(item.p.x, item.p.y + 7.1, item.p.z);
        dummy.updateMatrix();
        lampInst.setMatrixAt(idx, dummy.matrix);
      });
      this.group.add(poleInst, lampInst);
    }

    const dummy = new THREE.Object3D();
    const propCount = Math.max(24, Math.floor(130 * detailScale));

    if (type === 'city') {
      const bGeo = new THREE.BoxGeometry(1, 1, 1);
      const bMat = new THREE.MeshStandardMaterial({ color: 0x0e1525, roughness: 0.42, metalness: 0.65 });
      const bInst = new THREE.InstancedMesh(bGeo, bMat, propCount);
      const neonGeo = new THREE.BoxGeometry(1.04, 0.04, 1.04);
      const neonMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.def.accentSecondary) });
      const neonInst = new THREE.InstancedMesh(neonGeo, neonMat, propCount);
      const bandGeo = new THREE.BoxGeometry(1.03, 0.025, 1.03);
      const bandMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.def.accentPrimary) });
      const bandInst = new THREE.InstancedMesh(bandGeo, bandMat, propCount);

      for (let i = 0; i < propCount; i++) {
        const s = this.getSample(Math.floor((i / propCount) * this.samples.length));
        const side = i % 2 === 0 ? 1 : -1;
        const dist = this.def.roadHalfWidth + 18 + (i % 5) * 14;
        const pos = s.pos.clone().addScaledVector(s.right, side * dist);
        const w = 14 + (i % 4) * 5;
        const h = 28 + ((i * 17) % 68);
        dummy.position.set(pos.x, h * 0.5 - 5, pos.z);
        dummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0);
        dummy.scale.set(w, h, w);
        dummy.updateMatrix();
        bInst.setMatrixAt(i, dummy.matrix);

        dummy.position.y = h - 7;
        dummy.scale.set(w, 1.25, w);
        dummy.updateMatrix();
        neonInst.setMatrixAt(i, dummy.matrix);

        dummy.position.y = h * 0.52;
        dummy.scale.set(w, 1.0, w);
        dummy.updateMatrix();
        bandInst.setMatrixAt(i, dummy.matrix);
      }
      this.group.add(bInst, neonInst, bandInst);

      // Overhead Neon City Expressway Billboards
      const archMat = new THREE.MeshStandardMaterial({ color: 0x161f33, metalness: 0.7, roughness: 0.3 });
      const signCyan = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.def.accentPrimary) });
      const signPurp = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.def.accentSecondary) });
      for (const idx of [34, 132, 240, 355]) {
        const s = this.getSample(idx);
        if (s.isTunnel) continue;
        const sign = new THREE.Group();
        sign.position.copy(s.pos);
        sign.lookAt(s.pos.clone().add(s.tangent));
        const board = new THREE.Mesh(new THREE.BoxGeometry(this.def.roadHalfWidth * 2.1, 2.2, 0.7), archMat);
        board.position.set(0, 8.6, 0);
        const glow = new THREE.Mesh(
          new THREE.BoxGeometry(this.def.roadHalfWidth * 1.8, 1.1, 0.76),
          idx % 2 === 0 ? signCyan : signPurp
        );
        glow.position.set(0, 8.6, 0);
        sign.add(board, glow);
        this.group.add(sign);
      }
    } else if (type === 'mountain') {
      const rockGeo = new THREE.ConeGeometry(1, 1, 6);
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x3b4454, roughness: 0.92, metalness: 0.05 });
      const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, propCount);
      const treeGeo = new THREE.ConeGeometry(2.6, 11, 6);
      const treeMat = new THREE.MeshStandardMaterial({ color: 0x1b4332, roughness: 0.85 });
      const treeInst = new THREE.InstancedMesh(treeGeo, treeMat, propCount);

      for (let i = 0; i < propCount; i++) {
        const s = this.getSample(Math.floor((i / propCount) * this.samples.length));
        const side = i % 2 === 0 ? 1 : -1;
        const pos = s.pos.clone().addScaledVector(s.right, side * (this.def.roadHalfWidth + 24 + (i % 4) * 16));
        const h = 24 + ((i * 19) % 48);
        dummy.position.set(pos.x, pos.y + h * 0.35 - 10, pos.z);
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.scale.set(16 + (i % 3) * 8, h, 16 + (i % 4) * 7);
        dummy.updateMatrix();
        rockInst.setMatrixAt(i, dummy.matrix);

        const tPos = s.pos.clone().addScaledVector(s.right, -side * (this.def.roadHalfWidth + 7 + (i % 5) * 3.5));
        dummy.position.set(tPos.x, tPos.y + 4.5, tPos.z);
        dummy.scale.set(1, 1 + (i % 3) * 0.35, 1);
        dummy.updateMatrix();
        treeInst.setMatrixAt(i, dummy.matrix);
      }
      this.group.add(rockInst, treeInst);
    } else if (type === 'circuit') {
      // NIGHT CIRCUIT: Stadium floodlight towers, illuminated grandstands & pit garages
      const standCount = Math.max(16, Math.floor(38 * detailScale));
      const standGeo = new THREE.BoxGeometry(18, 8.5, 22);
      const standMat = new THREE.MeshStandardMaterial({ color: 0x182132, metalness: 0.55, roughness: 0.42 });
      const standInst = new THREE.InstancedMesh(standGeo, standMat, standCount);
      const fasciaGeo = new THREE.BoxGeometry(1.2, 1.1, 22.4);
      const fasciaMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.def.accentPrimary) });
      const fasciaInst = new THREE.InstancedMesh(fasciaGeo, fasciaMat, standCount);

      for (let i = 0; i < standCount; i++) {
        const s = this.getSample(Math.floor((i / standCount) * this.samples.length));
        const side = i % 2 === 0 ? 1 : -1;
        const pos = s.pos.clone().addScaledVector(s.right, side * (this.def.roadHalfWidth + 14.5));
        const yaw = Math.atan2(s.tangent.x, s.tangent.z);
        dummy.position.set(pos.x, pos.y + 3.2, pos.z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 0.8 + (i % 3) * 0.25, 1);
        dummy.updateMatrix();
        standInst.setMatrixAt(i, dummy.matrix);

        const fPos = s.pos.clone().addScaledVector(s.right, side * (this.def.roadHalfWidth + 6.2));
        dummy.position.set(fPos.x, fPos.y + 6.8, fPos.z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        fasciaInst.setMatrixAt(i, dummy.matrix);
      }
      this.group.add(standInst, fasciaInst);

      // Towering Stadium Floodlights around speedway
      const floodCount = Math.max(12, Math.floor(24 * detailScale));
      const towerGeo = new THREE.CylinderGeometry(0.42, 0.65, 26, 8);
      const towerMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.35 });
      const towerInst = new THREE.InstancedMesh(towerGeo, towerMat, floodCount);
      const bankGeo = new THREE.BoxGeometry(6.5, 2.2, 0.9);
      const bankMat = new THREE.MeshBasicMaterial({ color: 0xf0f9ff });
      const bankInst = new THREE.InstancedMesh(bankGeo, bankMat, floodCount);

      for (let i = 0; i < floodCount; i++) {
        const s = this.getSample(Math.floor((i / floodCount) * this.samples.length));
        const side = i % 2 === 0 ? -1 : 1;
        const pos = s.pos.clone().addScaledVector(s.right, side * (this.def.roadHalfWidth + 24));
        const yaw = Math.atan2(s.right.x * -side, s.right.z * -side);
        dummy.position.set(pos.x, pos.y + 12.5, pos.z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        towerInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(pos.x, pos.y + 25.2, pos.z);
        dummy.rotation.set(0.28, yaw, 0);
        dummy.updateMatrix();
        bankInst.setMatrixAt(i, dummy.matrix);
      }
      this.group.add(towerInst, bankInst);

      // Pit lane building complex near start straight
      const pitS = this.getSample(18);
      const pitBldg = new THREE.Group();
      pitBldg.position.copy(pitS.pos).addScaledVector(pitS.right, -(this.def.roadHalfWidth + 14));
      pitBldg.lookAt(pitS.pos.clone().add(pitS.tangent).addScaledVector(pitS.right, -(this.def.roadHalfWidth + 14)));
      const pitBox = new THREE.Mesh(
        new THREE.BoxGeometry(14, 7.5, 68),
        new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.65, roughness: 0.32 })
      );
      pitBox.position.set(0, 3.75, 0);
      const pitTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.55, 68.2),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(this.def.accentSecondary) })
      );
      pitTrim.position.set(7.1, 6.2, 0);
      pitBldg.add(pitBox, pitTrim);
      this.group.add(pitBldg);
    } else if (type === 'tunnel') {
      // FUTURISTIC TUNNEL: Outer cyber-conduit pylons & illuminated ring markers in open-air gaps
      const pylonCount = Math.max(20, Math.floor(64 * detailScale));
      const pGeo = new THREE.BoxGeometry(2.6, 18, 2.6);
      const pMat = new THREE.MeshStandardMaterial({ color: 0x111a2e, metalness: 0.72, roughness: 0.3 });
      const pInst = new THREE.InstancedMesh(pGeo, pMat, pylonCount);
      const tipGeo = new THREE.BoxGeometry(2.8, 0.85, 2.8);
      const tipMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.def.accentPrimary) });
      const tipInst = new THREE.InstancedMesh(tipGeo, tipMat, pylonCount);

      for (let i = 0; i < pylonCount; i++) {
        const s = this.getSample(Math.floor((i / pylonCount) * this.samples.length));
        const side = i % 2 === 0 ? 1 : -1;
        const pos = s.pos.clone().addScaledVector(s.right, side * (this.def.roadHalfWidth + 11 + (i % 3) * 7));
        const hScale = 0.8 + (i % 4) * 0.45;
        dummy.position.set(pos.x, pos.y + 8 * hScale - 4, pos.z);
        dummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0);
        dummy.scale.set(1, hScale, 1);
        dummy.updateMatrix();
        pInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(pos.x, pos.y + 16 * hScale - 4, pos.z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        tipInst.setMatrixAt(i, dummy.matrix);
      }
      this.group.add(pInst, tipInst);
    } else {
      // Coastal palms & sandstone cliffs
      const trunkGeo = new THREE.CylinderGeometry(0.24, 0.38, 10, 6);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6c4f3d, roughness: 0.9 });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, propCount);
      const crownGeo = new THREE.ConeGeometry(3.2, 2.2, 7);
      const crownMat = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.75 });
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, propCount);

      for (let i = 0; i < propCount; i++) {
        const s = this.getSample(Math.floor((i / propCount) * this.samples.length));
        const side = i % 2 === 0 ? 1 : -1;
        const pos = s.pos.clone().addScaledVector(s.right, side * (this.def.roadHalfWidth + 6.5 + (i % 4) * 4));
        dummy.position.set(pos.x, pos.y + 4.8, pos.z);
        dummy.rotation.set(0.08 * side, i * 0.5, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(pos.x, pos.y + 9.8, pos.z);
        dummy.updateMatrix();
        crownInst.setMatrixAt(i, dummy.matrix);
      }
      this.group.add(trunkInst, crownInst);
    }
  }
}
