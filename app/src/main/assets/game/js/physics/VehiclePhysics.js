import * as THREE from '../../vendor/three.module.min.js';

const GEAR_RATIOS = [0, 3.2, 2.25, 1.65, 1.25, 0.98, 0.78];

export class VehiclePhysics {
  constructor(carDef, effectiveStats, trackWorld, envLighting = null) {
    this.carDef = carDef;
    this.stats = effectiveStats;
    this.track = trackWorld;
    this.envLighting = envLighting;

    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.yaw = 0; // 0 faces +Z
    this.angularVel = 0;
    this.steerAngle = 0;

    this.speedMs = 0;
    this.speedKmh = 0;
    this.gear = 1;
    this.rpmNorm = 0.18;

    // Nitro
    this.nitro = 0.65; // 0..1
    this.nitroActive = false;
    this.nitroJustActivated = false;
    this.perfectNitroActive = false;
    this.nitroHoldTime = 0;
    this.nitroBurstTimer = 0;
    this.nitroIntensity = 0; // 0..1 smooth visual/camera envelope

    // Drift
    this.isDrifting = false;
    this.driftAngleDeg = 0;
    this.driftCombo = 1.0;
    this.currentDriftPts = 0;
    this.totalDriftPts = 0;
    this.driftSilenceTimer = 0;

    // Airborne & Stunts
    this.airborne = false;
    this.verticalVel = 0;
    this.airTime = 0;
    this.jumpStartPos = new THREE.Vector3();
    this.airPitch = 0;
    this.airRoll = 0;
    this.airSpinAccum = 0;
    this.totalStuntPts = 0;
    this.longestJumpM = 0;
    this.lastStuntBanner = '';

    // Track progress & collision recovery
    this.trackHintIndex = 0;
    this.lastTrackInfo = null;
    this.lap = 1;
    this.prevS = 0;
    this.totalProgress = 0;
    this.wrongWay = false;
    this.collisionCooldown = 0;
    this.cameraShake = 0;
    this.stuckTimer = 0;
    this.isStuckPrompt = false;
  }

  placeOnGrid(sDistance, lateralOffset) {
    const pt = this.track.getPointAtS(sDistance, lateralOffset);
    this.position.copy(pt.pos);
    this.position.y += 0.02;
    this.yaw = Math.atan2(pt.tangent.x, pt.tangent.z);
    this.velocity.set(0, 0, 0);
    this.angularVel = 0;
    this.speedMs = 0;
    this.speedKmh = 0;
    this.airborne = false;
    this.verticalVel = 0;
    this.airPitch = 0;
    this.airRoll = 0;
    this.stuckTimer = 0;
    this.isStuckPrompt = false;
    this.lastTrackInfo = this.track.projectToTrack(this.position, -1);
    this.trackHintIndex = this.lastTrackInfo.index;
    this.prevS = this.lastTrackInfo.s;
  }

  resetToNearestValidRoad() {
    const info = this.track.projectToTrack(this.position, this.trackHintIndex);
    this.position.copy(info.centerPos);
    this.position.y = info.baseRoadY + 0.12;
    this.yaw = Math.atan2(info.tangent.x, info.tangent.z);
    this.velocity.copy(info.tangent).multiplyScalar(8); // gentle rolling start out of trouble
    this.angularVel = 0;
    this.verticalVel = 0;
    this.airborne = false;
    this.airPitch = 0;
    this.airRoll = 0;
    this.stuckTimer = 0;
    this.isStuckPrompt = false;
    info.lateralOffset = 0;
    this.lastTrackInfo = info;
  }

  step(dt, input, effects, sound, onStuntComplete) {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    if (this.collisionCooldown > 0) this.collisionCooldown -= clampedDt;
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - clampedDt * 2.8);

    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const vForward = this.velocity.dot(forward);
    const vLateral = this.velocity.dot(right);
    const absSpeed = Math.hypot(vForward, vLateral);
    const maxSpeedMs = this.stats.topSpeedKmh / 3.6;

    // 1. Nitro logic + Perfect Nitro sweet spot (55%..77%) + Ignition Surge
    const wantsNitro = input.nitro && this.nitro > 0.03;
    this.nitroJustActivated = false;
    if (wantsNitro && !this.nitroActive) {
      this.perfectNitroActive = this.nitro >= 0.55 && this.nitro <= 0.77;
      this.nitroJustActivated = true;
      this.nitroBurstTimer = this.perfectNitroActive ? 0.65 : 0.45;
      // Immediate visceral ignition surge when rolling forward
      if (!this.airborne && vForward >= -0.5) {
        const kick = this.perfectNitroActive ? 5.2 : 3.4;
        this.velocity.addScaledVector(forward, kick);
      }
    }
    this.nitroActive = wantsNitro;
    if (this.nitroActive) {
      this.nitroHoldTime += clampedDt;
      if (this.nitroBurstTimer > 0) this.nitroBurstTimer = Math.max(0, this.nitroBurstTimer - clampedDt);
      const drainRate = this.perfectNitroActive ? 0.175 : 0.235;
      this.nitro = Math.max(0, this.nitro - drainRate * clampedDt);
      const targetIntensity = this.perfectNitroActive ? 1.0 : 0.82;
      this.nitroIntensity += (targetIntensity - this.nitroIntensity) * Math.min(1, clampedDt * 12);
      if (this.nitro <= 0.01) {
        this.nitroActive = false;
        this.perfectNitroActive = false;
      }
    } else {
      this.nitroHoldTime = 0;
      this.nitroBurstTimer = 0;
      const refill = 0.045 + (this.isDrifting ? 0.095 : 0) + (this.airborne ? 0.08 : 0);
      this.nitro = Math.min(1.0, this.nitro + refill * clampedDt);
      this.perfectNitroActive = false;
      this.nitroIntensity += (0 - this.nitroIntensity) * Math.min(1, clampedDt * 5.5);
    }

    // 2. Steering (speed-sensitive + counter-steer assist)
    const speedFactor = Math.min(1, absSpeed / 14);
    const highSpeedDamp = 1 / (1 + absSpeed * 0.014);
    const targetSteer = input.steer * (0.58 * this.stats.handling) * highSpeedDamp;
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, clampedDt * 12);

    // 3. Longitudinal acceleration / braking / reverse
    const burstScale = this.nitroBurstTimer > 0 ? 1.18 : 1.0;
    const nitroBoostMult = this.nitroActive
      ? (this.perfectNitroActive ? 1.48 : 1.32) * (0.88 + this.stats.nitroPower * 0.26) * burstScale
      : 1.0;

    const effectiveMaxMs = maxSpeedMs * (this.nitroActive ? (this.perfectNitroActive ? 1.26 : 1.17) : 1.0);
    const baseAccel = (14.5 + this.stats.accel * 19.5) * nitroBoostMult;
    const brakeForce = 24 + this.stats.braking * 20;

    let longForce = 0;
    if (!this.airborne) {
      if (input.throttle > 0) {
        const headroom = Math.max(0, 1 - Math.max(0, vForward) / effectiveMaxMs);
        longForce += input.throttle * baseAccel * (0.28 + 0.72 * headroom);
      }
      if (input.brake > 0) {
        if (vForward > 1.2) {
          longForce -= input.brake * brakeForce;
        } else {
          // Smooth Reverse up to 55 km/h
          if (vForward > -15.3) {
            longForce -= input.brake * 16.0;
          }
        }
      }

      // Rolling resistance + aerodynamic drag
      longForce -= vForward * 0.14 + vForward * Math.abs(vForward) * 0.0022;
    }

    // 4. Drifting & Lateral Grip
    const steerMag = Math.abs(input.steer);
    const slipAngleRad = absSpeed > 4 ? Math.atan2(vLateral, Math.max(2, Math.abs(vForward))) : 0;
    this.driftAngleDeg = Math.round(Math.abs(THREE.MathUtils.radToDeg(slipAngleRad)));

    const initiatingDrift = !this.airborne && absSpeed > 14 && (input.handbrake || (steerMag > 0.42 && this.driftAngleDeg > 10));
    this.isDrifting = initiatingDrift && steerMag > 0.08;

    const rainGripScale = this.envLighting?.isRain ? 0.93 : 1.0;
    const gripCoeff = this.airborne
      ? 0.2
      : (this.isDrifting
        ? (input.handbrake ? 1.15 : 1.75) * (1.22 - this.stats.driftFactor * 0.35)
        : (6.4 + this.stats.grip * 3.8)) * rainGripScale;

    const latCorrection = -vLateral * gripCoeff;

    // Yaw rate response
    const turnDirection = vForward >= -0.5 ? 1 : -1;
    const driftTurnBoost = this.isDrifting ? (input.handbrake ? 1.62 : 1.38) : 1.0;
    const desiredYawRate = input.steer * (1.85 + this.stats.handling * 1.05) * speedFactor * driftTurnBoost * turnDirection;
    this.angularVel += (desiredYawRate - this.angularVel) * Math.min(1, clampedDt * (this.isDrifting ? 8.5 : 11.5));
    this.yaw += this.angularVel * clampedDt;

    // Apply forces to world velocity
    if (!this.airborne) {
      this.velocity.addScaledVector(forward, longForce * clampedDt);
      this.velocity.addScaledVector(right, latCorrection * clampedDt);
      // Slight speed retention while drifting so drift feels fast & thrilling
      if (this.isDrifting && input.throttle > 0.2 && absSpeed < effectiveMaxMs * 0.85) {
        this.velocity.addScaledVector(forward, 3.2 * clampedDt);
      }
    } else {
      // Mid-air gentle steering & roll/spin stunts
      this.yaw += input.steer * 1.15 * clampedDt;
      if (input.handbrake && Math.abs(input.steer) > 0.2) {
        this.airSpinAccum += Math.abs(input.steer) * 3.8 * clampedDt;
        this.yaw += input.steer * 2.6 * clampedDt;
      }
      if (input.nitro && Math.abs(input.steer) > 0.2) {
        this.airRoll += input.steer * 4.2 * clampedDt;
      }
    }

    // Clamp max velocity safety
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (horizSpeed > effectiveMaxMs * 1.08) {
      const s = (effectiveMaxMs * 1.08) / horizSpeed;
      this.velocity.x *= s;
      this.velocity.z *= s;
    }

    // Integrate position
    this.position.x += this.velocity.x * clampedDt;
    this.position.z += this.velocity.z * clampedDt;

    // 5. Project onto Track Spline & Handle Ramps / Gravity / Borders
    const info = this.track.projectToTrack(this.position, this.trackHintIndex);
    this.trackHintIndex = info.index;
    this.lastTrackInfo = info;

    // Ramp launch detection
    if (!this.airborne && info.rampSlope > 0.05 && vForward > 16) {
      const launchVy = vForward * info.rampSlope * 1.15;
      if (launchVy > this.verticalVel) this.verticalVel = launchVy;
    }

    const prevAirborne = this.airborne;
    if (this.position.y > info.roadY + 0.14 || this.verticalVel > 1.8) {
      if (!prevAirborne) {
        this.airborne = true;
        this.airTime = 0;
        this.airSpinAccum = 0;
        this.airRoll = 0;
        this.jumpStartPos.copy(this.position);
      }
      this.airTime += clampedDt;
      this.verticalVel -= 19.6 * clampedDt; // gravity
      this.position.y += this.verticalVel * clampedDt;
      this.airPitch = THREE.MathUtils.clamp(this.verticalVel * 0.032, -0.35, 0.35);

      if (this.position.y <= info.roadY) {
        this.position.y = info.roadY;
        this.airborne = false;
        this.verticalVel = 0;

        // Evaluate completed jump & stunts ONLY upon clean landing
        const jumpDist = Math.hypot(this.position.x - this.jumpStartPos.x, this.position.z - this.jumpStartPos.z);
        if (this.airTime > 0.42 && jumpDist > 12) {
          let pts = Math.round(jumpDist * 14 + this.airTime * 180);
          const labels = [`AIR ${Math.round(jumpDist)}M`];
          if (Math.abs(this.airRoll) >= Math.PI * 1.35) {
            pts += 550;
            labels.push('BARREL ROLL!');
          }
          if (this.airSpinAccum >= Math.PI * 1.25) {
            pts += 450;
            labels.push('FLAT SPIN!');
          }
          this.totalStuntPts += pts;
          if (jumpDist > this.longestJumpM) this.longestJumpM = jumpDist;
          this.lastStuntBanner = `${labels.join(' • ')} +${pts}`;
          this.nitro = Math.min(1, this.nitro + 0.16);
          this.cameraShake = 0.25;
          if (sound) sound.playCollision(0.35);
          if (onStuntComplete) onStuntComplete(this.lastStuntBanner, pts, jumpDist);
        }
        this.airPitch = 0;
        this.airRoll = 0;
      }
    } else {
      this.airborne = false;
      this.verticalVel = 0;
      this.position.y = info.roadY;
      this.airPitch = info.rampSlope * 0.7;
      this.airRoll *= 0.82;
    }

    // 6. CRITICAL PART 9: Continuous Track Border & Anti-Trap Collision
    const carHalfW = this.carDef.dimensions.width * 0.52;
    const maxLat = info.halfWidth - carHalfW;
    if (Math.abs(info.lateralOffset) > maxLat) {
      const sign = Math.sign(info.lateralOffset);
      const excess = Math.abs(info.lateralOffset) - maxLat;

      // Project cleanly inside the drivable road boundary
      this.position.addScaledVector(info.right, -sign * (excess + 0.15));
      info.lateralOffset = sign * Math.max(0, maxLat - 0.15);

      // Dampen & reflect only outward lateral velocity so car glides along wall cleanly
      const latVelAlongWall = this.velocity.dot(info.right);
      if (latVelAlongWall * sign > 0) {
        this.velocity.addScaledVector(info.right, -latVelAlongWall * 1.25);
      }

      // Reduce speed realistically & steer nose softly back toward track tangent
      const speedLoss = Math.min(0.24, 0.06 + excess * 0.05);
      this.velocity.multiplyScalar(1 - speedLoss);

      const trackYaw = Math.atan2(info.tangent.x, info.tangent.z);
      let yawDiff = trackYaw - this.yaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      this.yaw += yawDiff * 0.28;

      if (this.collisionCooldown <= 0 && absSpeed > 8) {
        this.collisionCooldown = 0.26;
        this.cameraShake = Math.min(0.65, absSpeed / 55);
        if (sound) sound.playCollision(Math.min(1, absSpeed / 45));
        if (effects) {
          effects.emit(
            this.position.clone().addScaledVector(info.right, sign * carHalfW).add(new THREE.Vector3(0, 0.5, 0)),
            new THREE.Vector3(-sign * info.right.x * 5, 3.5, -sign * info.right.z * 5),
            0xffd166,
            0.55,
            0.35,
            1.4
          );
        }
      }
    }

    // 7. Drift Scoring & Smoke/Skid Visuals
    if (this.isDrifting && this.driftAngleDeg >= 10 && absSpeed > 12) {
      this.driftSilenceTimer = 0;
      const gain = (absSpeed * 0.85 + this.driftAngleDeg * 1.1) * clampedDt * this.driftCombo;
      this.currentDriftPts += gain;
      this.driftCombo = Math.min(5.0, 1.0 + Math.floor(this.currentDriftPts / 450) * 0.5);

      if (effects && Math.random() < 0.65) {
        const rearL = this.position.clone().addScaledVector(forward, -1.5).addScaledVector(right, -0.8);
        const rearR = this.position.clone().addScaledVector(forward, -1.5).addScaledVector(right, 0.8);
        effects.emit(rearL, new THREE.Vector3(0, 1.4, 0), 0xcbd5e1, 0.65, 0.5, 2.4);
        effects.emit(rearR, new THREE.Vector3(0, 1.4, 0), 0xcbd5e1, 0.65, 0.5, 2.4);
        effects.addSkid(rearL, this.yaw);
        effects.addSkid(rearR, this.yaw);
      }
    } else if (this.currentDriftPts > 0) {
      this.driftSilenceTimer += clampedDt;
      if (this.driftSilenceTimer > 1.1) {
        this.totalDriftPts += Math.round(this.currentDriftPts);
        this.currentDriftPts = 0;
        this.driftCombo = 1.0;
      }
    }

    // 8. Speed, Gearbox & RPM
    this.speedMs = Math.hypot(this.velocity.x, this.velocity.z);
    this.speedKmh = Math.round(this.speedMs * 3.6);
    const prevGear = this.gear;
    const normSpd = Math.min(1.15, this.speedMs / maxSpeedMs);

    if (vForward < -0.5) {
      this.gear = 'R';
      this.rpmNorm = Math.min(0.95, 0.25 + Math.abs(vForward) / 16);
    } else if (this.speedKmh < 3 && input.throttle < 0.05) {
      this.gear = 'N';
      this.rpmNorm = 0.16;
    } else {
      const g = Math.min(6, Math.max(1, Math.floor(normSpd * 5.6) + 1));
      this.gear = g;
      if (typeof prevGear === 'number' && g > prevGear && sound) {
        sound.playGearShift();
      }
      const gearWindow = (normSpd * 6) - (g - 1);
      this.rpmNorm = THREE.MathUtils.clamp(0.32 + gearWindow * 0.64 + (this.nitroActive ? 0.1 : 0), 0.22, 1.02);
    }

    // 9. Lap & Progress Tracking + Wrong-Way check
    const ds = info.s - this.prevS;
    const totalLen = this.track.totalLength;
    let deltaS = ds;
    if (ds < -totalLen * 0.5) {
      deltaS = ds + totalLen;
      this.lap += 1;
    } else if (ds > totalLen * 0.5) {
      deltaS = ds - totalLen;
      this.lap = Math.max(1, this.lap - 1);
    }
    this.totalProgress += deltaS;
    this.prevS = info.s;

    const dirDot = forward.dot(info.tangent);
    this.wrongWay = this.speedKmh > 18 && dirDot < -0.35;

    // 10. Stuck Detection & Auto-Recovery
    if (input.throttle > 0.35 && this.speedKmh < 12 && !this.airborne) {
      this.stuckTimer += clampedDt;
      this.isStuckPrompt = this.stuckTimer > 1.8;
      if (this.stuckTimer > 4.8) {
        this.resetToNearestValidRoad();
      }
    } else {
      this.stuckTimer = 0;
      this.isStuckPrompt = false;
    }
  }
}
