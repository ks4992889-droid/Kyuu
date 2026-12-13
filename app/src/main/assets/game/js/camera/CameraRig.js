import * as THREE from '../../vendor/three.module.min.js';

export const CAMERA_MODES = ['chase', 'racing', 'hood'];

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.modeIndex = 0;
    this.currentPos = new THREE.Vector3(0, 4, -8);
    this.currentLook = new THREE.Vector3(0, 1, 5);
    this.currentFov = 62;

    // Garage orbit state with inertia + dynamic per-car framing
    this.baseGarageDist = 6.4;
    this.orbitYaw = 0.68;
    this.orbitPitch = 0.20;
    this.orbitDist = 6.4;
    this.targetYaw = 0.68;
    this.targetPitch = 0.20;
    this.targetDist = 6.4;
    this.yawVelocity = 0;
    this.autoRotateSpeed = 0.08;
    this.userDragging = false;
  }

  getModeName() {
    return CAMERA_MODES[this.modeIndex];
  }

  cycleMode() {
    this.modeIndex = (this.modeIndex + 1) % CAMERA_MODES.length;
    return this.getModeName();
  }

  frameCar(carDef) {
    const L = carDef?.dimensions?.length || 4.6;
    const W = carDef?.dimensions?.width || 2.04;
    const maxSpan = Math.max(L, W * 1.9);
    this.baseGarageDist = THREE.MathUtils.clamp(maxSpan * 1.32, 5.6, 7.2);
  }

  setGaragePreset(preset) {
    const d = this.baseGarageDist;
    const map = {
      threeQuarter: { yaw: 0.68, pitch: 0.20, dist: d },
      front: { yaw: 0.0, pitch: 0.14, dist: d * 0.90 },
      rear: { yaw: Math.PI, pitch: 0.17, dist: d * 0.92 },
      left: { yaw: -Math.PI * 0.5, pitch: 0.13, dist: d * 0.98 },
      right: { yaw: Math.PI * 0.5, pitch: 0.13, dist: d * 0.98 }
    };
    const p = map[preset] || map.threeQuarter;
    this.targetYaw = p.yaw;
    this.targetPitch = p.pitch;
    this.targetDist = p.dist;
    this.yawVelocity = 0;
  }

  applyOrbitDrag(dx, dy) {
    this.userDragging = true;
    const deltaYaw = -dx * 0.0085;
    this.targetYaw += deltaYaw;
    this.yawVelocity = deltaYaw * 36;
    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dy * 0.0055, 0.06, 0.68);
  }

  endOrbitDrag() {
    this.userDragging = false;
  }

  applyZoomDelta(delta) {
    this.targetDist = THREE.MathUtils.clamp(this.targetDist + delta, 3.7, 10.5);
  }

  snapToCar(physics) {
    const fwd = new THREE.Vector3(Math.sin(physics.yaw), 0, Math.cos(physics.yaw));
    this.currentPos.copy(physics.position).addScaledVector(fwd, -7.8).add(new THREE.Vector3(0, 3.1, 0));
    this.currentLook.copy(physics.position).addScaledVector(fwd, 9).add(new THREE.Vector3(0, 1.0, 0));
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  updateRaceCamera(physics, dt) {
    const mode = this.getModeName();
    const fwd = new THREE.Vector3(Math.sin(physics.yaw), 0, Math.cos(physics.yaw));
    const right = new THREE.Vector3(Math.cos(physics.yaw), 0, -Math.sin(physics.yaw));

    const speedRatio = Math.min(1.15, physics.speedKmh / 320);
    const nitroLevel = Math.max(0, Math.min(1, physics.nitroIntensity || (physics.nitroActive ? 1 : 0)));
    const nitroBurst = Math.max(0, Math.min(1, (physics.nitroBurstTimer || 0) / 0.65));
    let desiredPos = new THREE.Vector3();
    let desiredLook = new THREE.Vector3();
    const rawFov = 62 + speedRatio * 17 + nitroLevel * (physics.perfectNitroActive ? 13 : 10) + nitroBurst * 2.5;
    let targetFov = Math.min(92, rawFov);

    if (mode === 'hood') {
      desiredPos.copy(physics.position)
        .addScaledVector(fwd, 0.55)
        .add(new THREE.Vector3(0, 1.24, 0));
      desiredLook.copy(physics.position)
        .addScaledVector(fwd, 28)
        .add(new THREE.Vector3(0, 1.1 + physics.airPitch * 6, 0));
      targetFov = Math.min(94, targetFov + 4);
      this.currentPos.copy(desiredPos);
      this.currentLook.lerp(desiredLook, Math.min(1, dt * 22));
    } else {
      const isRacing = mode === 'racing';
      const nitroPullback = nitroLevel * 0.45 + nitroBurst * 0.45;
      const dist = (isRacing ? 5.3 : 7.6 + speedRatio * 0.9) + nitroPullback;
      const height = isRacing ? 1.75 : 2.95 + (physics.airborne ? 0.5 : 0);
      const driftSwing = physics.isDrifting ? -Math.sign(physics.steerAngle || 0.01) * 0.9 : 0;

      desiredPos.copy(physics.position)
        .addScaledVector(fwd, -dist)
        .addScaledVector(right, driftSwing)
        .add(new THREE.Vector3(0, height, 0));

      if (physics.lastTrackInfo) {
        const minCamY = physics.lastTrackInfo.baseRoadY + 1.15;
        if (desiredPos.y < minCamY) desiredPos.y = minCamY;
      }

      desiredLook.copy(physics.position)
        .addScaledVector(fwd, 11)
        .add(new THREE.Vector3(0, 1.15, 0));

      const smooth = Math.min(1, dt * (isRacing ? 11 : 8.5));
      this.currentPos.lerp(desiredPos, smooth);
      this.currentLook.lerp(desiredLook, Math.min(1, dt * 14));
    }

    const shakeMag = Math.min(0.18, physics.cameraShake * 0.25 + nitroLevel * 0.042 + nitroBurst * 0.035);
    if (shakeMag > 0.002) {
      this.camera.position.set(
        this.currentPos.x + (Math.random() - 0.5) * shakeMag,
        this.currentPos.y + (Math.random() - 0.5) * shakeMag,
        this.currentPos.z + (Math.random() - 0.5) * shakeMag
      );
    } else {
      this.camera.position.copy(this.currentPos);
    }

    this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 7.5);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(this.currentLook);
  }

  updateMenuShowcase(timeSec) {
    const angle = timeSec * 0.30;
    const dist = 6.2;
    this.camera.position.set(Math.sin(angle) * dist, 1.95, Math.cos(angle) * dist);
    this.camera.lookAt(0, 0.72, 0);
    if (Math.abs(this.camera.fov - 46) > 0.1) {
      this.camera.fov = 46;
      this.camera.updateProjectionMatrix();
    }
  }

  updateGarageOrbit(dt) {
    if (!this.userDragging && Math.abs(this.yawVelocity) > 0.002) {
      this.targetYaw += this.yawVelocity * dt;
      this.yawVelocity *= Math.pow(0.06, dt);
    }

    this.orbitYaw += (this.targetYaw - this.orbitYaw) * Math.min(1, dt * 10);
    this.orbitPitch += (this.targetPitch - this.orbitPitch) * Math.min(1, dt * 10);
    this.orbitDist += (this.targetDist - this.orbitDist) * Math.min(1, dt * 10);

    const cosP = Math.cos(this.orbitPitch);
    this.camera.position.set(
      Math.sin(this.orbitYaw) * cosP * this.orbitDist,
      0.68 + Math.sin(this.orbitPitch) * this.orbitDist,
      Math.cos(this.orbitYaw) * cosP * this.orbitDist
    );
    this.camera.lookAt(0, 0.62, 0);
    if (Math.abs(this.camera.fov - 44) > 0.1) {
      this.camera.fov = 44;
      this.camera.updateProjectionMatrix();
    }
  }
}
