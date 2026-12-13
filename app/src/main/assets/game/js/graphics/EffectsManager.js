import * as THREE from '../../vendor/three.module.min.js';

export class EffectsManager {
  constructor(scene, maxParticles = 140, options = {}) {
    this.scene = scene;
    this.particles = [];
    this.skidMarks = [];
    this.shockwaves = [];
    this.speedStreaks = [];
    this.rainDrops = [];
    this.skidIndex = 0;
    this.maxSkids = 110;
    this.rainEnabled = !!options.isRain;
    const particleScale = typeof options.particleScale === 'number' ? options.particleScale : 1.0;

    // 1. General smoke / spark / spray particle pool
    const geo = new THREE.SphereGeometry(0.32, 6, 6);
    for (let i = 0; i < maxParticles; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xdbeafe,
        transparent: true,
        opacity: 0.0,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        grow: 1,
        baseOpacity: 0.65
      });
    }

    // 2. Skid mark pool
    const skidGeo = new THREE.PlaneGeometry(0.42, 1.45);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x05070b,
      transparent: true,
      opacity: 0.55,
      depthWrite: false
    });
    for (let i = 0; i < this.maxSkids; i++) {
      const m = new THREE.Mesh(skidGeo, skidMat);
      m.visible = false;
      this.scene.add(m);
      this.skidMarks.push(m);
    }

    // 3. Nitro ignition shockwave ring pool
    const ringGeo = new THREE.RingGeometry(0.45, 0.72, 24);
    for (let i = 0; i < 6; i++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(ringGeo, ringMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({ mesh, vel: new THREE.Vector3(), life: 0, maxLife: 0.35, growSpeed: 9.5 });
    }

    // 4. High-speed / Nitro 3D road streak pool
    const streakCount = Math.max(12, Math.floor(34 * particleScale));
    const streakGeo = new THREE.BoxGeometry(0.045, 0.045, 3.8);
    for (let i = 0; i < streakCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xf0f9ff : 0x00e5ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(streakGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.speedStreaks.push({ mesh, vel: new THREE.Vector3(), life: 0, maxLife: 0.28 });
    }

    // 5. Dynamic Storm Rain particle pool (only populated when rain is active)
    if (this.rainEnabled) {
      const rainCount = Math.max(36, Math.floor(110 * particleScale));
      const rainGeo = new THREE.BoxGeometry(0.022, 1.35, 0.022);
      const rainMat = new THREE.MeshBasicMaterial({
        color: 0xcbe7ff,
        transparent: true,
        opacity: 0.42,
        depthWrite: false
      });
      for (let i = 0; i < rainCount; i++) {
        const mesh = new THREE.Mesh(rainGeo, rainMat);
        mesh.position.set(
          (Math.random() - 0.5) * 44,
          Math.random() * 16,
          (Math.random() - 0.5) * 48
        );
        mesh.rotation.x = 0.16;
        this.scene.add(mesh);
        this.rainDrops.push({
          mesh,
          fallSpeed: 24 + Math.random() * 10
        });
      }
    }
  }

  emit(pos, vel, colorHex, size = 0.7, maxLife = 0.55, grow = 2.2, baseOpacity = 0.65) {
    for (const p of this.particles) {
      if (p.life <= 0) {
        p.life = maxLife;
        p.maxLife = maxLife;
        p.grow = grow;
        p.baseOpacity = baseOpacity;
        p.vel.copy(vel);
        p.mesh.position.copy(pos);
        p.mesh.scale.setScalar(size);
        p.mesh.material.color.setHex(colorHex);
        p.mesh.material.opacity = baseOpacity;
        p.mesh.visible = true;
        return;
      }
    }
  }

  emitNitroShockwave(pos, yaw, isPerfect = false) {
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    for (const sw of this.shockwaves) {
      if (sw.life <= 0) {
        sw.life = 0.36;
        sw.maxLife = 0.36;
        sw.growSpeed = isPerfect ? 13.5 : 9.8;
        sw.mesh.position.copy(pos).addScaledVector(fwd, -2.35).add(new THREE.Vector3(0, 0.46, 0));
        sw.mesh.rotation.set(0, yaw, 0);
        sw.mesh.scale.setScalar(0.65);
        sw.mesh.material.color.setHex(isPerfect ? 0xe0f2fe : 0x00e5ff);
        sw.mesh.material.opacity = 0.85;
        sw.mesh.visible = true;
        sw.vel.copy(fwd).multiplyScalar(-8);
        return;
      }
    }
  }

  emitNitroTrail(pos, yaw, speedMs, isPerfect = false) {
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));

    // Blue-white exhaust plasma sparks & heat mist
    const exhaustPos = pos.clone()
      .addScaledVector(fwd, -2.4)
      .addScaledVector(right, (Math.random() - 0.5) * 0.42)
      .add(new THREE.Vector3(0, 0.34 + Math.random() * 0.14, 0));
    const backVel = fwd.clone()
      .multiplyScalar(-(12 + speedMs * 0.25))
      .add(new THREE.Vector3((Math.random() - 0.5) * 1.8, 0.7 + Math.random() * 1.1, (Math.random() - 0.5) * 1.8));
    this.emit(
      exhaustPos,
      backVel,
      Math.random() < 0.45 ? 0xf0f9ff : (isPerfect ? 0x38bdf8 : 0x00e5ff),
      0.34 + Math.random() * 0.22,
      0.24,
      1.8,
      0.72
    );

    // Occasional road-level speed streak rushing past car flanks
    if (Math.random() < 0.72) {
      for (const st of this.speedStreaks) {
        if (st.life <= 0) {
          st.life = 0.24;
          st.maxLife = 0.24;
          const sideSign = Math.random() < 0.5 ? -1 : 1;
          const lateral = sideSign * (1.8 + Math.random() * 4.8);
          const ahead = 14 + Math.random() * 18;
          st.mesh.position.copy(pos)
            .addScaledVector(fwd, ahead)
            .addScaledVector(right, lateral)
            .add(new THREE.Vector3(0, 0.22 + Math.random() * 1.4, 0));
          st.mesh.rotation.set(0, yaw, 0);
          st.mesh.material.color.setHex(isPerfect ? 0xe0f7ff : 0x00e5ff);
          st.mesh.material.opacity = 0.78;
          st.mesh.visible = true;
          st.vel.copy(fwd).multiplyScalar(-(38 + speedMs * 0.65));
          break;
        }
      }
    }
  }

  emitRainSpray(pos, yaw, speedMs) {
    if (!this.rainEnabled || speedMs < 11 || Math.random() > 0.55) return;
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    for (const side of [-0.95, 0.95]) {
      const wheelPos = pos.clone()
        .addScaledVector(fwd, -1.65)
        .addScaledVector(right, side)
        .add(new THREE.Vector3(0, 0.22, 0));
      const sprayVel = fwd.clone()
        .multiplyScalar(-Math.min(18, speedMs * 0.35))
        .addScaledVector(right, side * 1.4)
        .add(new THREE.Vector3(0, 1.8 + Math.random() * 1.2, 0));
      this.emit(wheelPos, sprayVel, 0xbfd9f2, 0.42, 0.32, 2.2, 0.36);
    }
  }

  updateRain(dt, anchorPos, yaw, speedMs = 0) {
    if (!this.rainEnabled || this.rainDrops.length === 0) return;
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const windBack = Math.min(26, speedMs * 0.45);

    for (const d of this.rainDrops) {
      d.mesh.position.y -= d.fallSpeed * dt;
      d.mesh.position.x -= fwdX * windBack * dt;
      d.mesh.position.z -= fwdZ * windBack * dt;

      const relX = d.mesh.position.x - anchorPos.x;
      const relZ = d.mesh.position.z - anchorPos.z;
      if (
        d.mesh.position.y < anchorPos.y - 1.0 ||
        Math.abs(relX) > 26 ||
        Math.abs(relZ) > 32
      ) {
        const ahead = 8 + (Math.random() - 0.35) * 34;
        const side = (Math.random() - 0.5) * 38;
        d.mesh.position.set(
          anchorPos.x + fwdX * ahead - fwdZ * side,
          anchorPos.y + 8 + Math.random() * 10,
          anchorPos.z + fwdZ * ahead + fwdX * side
        );
      }
    }
  }

  addSkid(pos, yaw) {
    const m = this.skidMarks[this.skidIndex];
    this.skidIndex = (this.skidIndex + 1) % this.maxSkids;
    m.position.set(pos.x, pos.y + 0.04, pos.z);
    m.rotation.set(0, yaw, 0);
    m.visible = true;
  }

  update(dt) {
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      const norm = p.life / p.maxLife;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.addScalar(p.grow * dt);
      p.mesh.material.opacity = norm * p.baseOpacity;
    }

    for (const sw of this.shockwaves) {
      if (sw.life <= 0) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.mesh.visible = false;
        continue;
      }
      const norm = sw.life / sw.maxLife;
      sw.mesh.position.addScaledVector(sw.vel, dt);
      sw.mesh.scale.addScalar(sw.growSpeed * dt);
      sw.mesh.material.opacity = norm * 0.85;
    }

    for (const st of this.speedStreaks) {
      if (st.life <= 0) continue;
      st.life -= dt;
      if (st.life <= 0) {
        st.mesh.visible = false;
        continue;
      }
      const norm = st.life / st.maxLife;
      st.mesh.position.addScaledVector(st.vel, dt);
      st.mesh.material.opacity = norm * 0.75;
    }
  }
}
