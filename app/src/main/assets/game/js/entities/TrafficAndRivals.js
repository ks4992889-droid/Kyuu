import * as THREE from '../../vendor/three.module.min.js';
import { CARS } from '../data/cars.js';
import { buildCarMesh } from '../graphics/CarFactory.js';

export class TrafficAndRivalsManager {
  constructor(scene, trackWorld) {
    this.scene = scene;
    this.track = trackWorld;
    this.rivals = [];
    this.traffic = [];
  }

  spawnRivals(count, difficulty = 0.8, playerCarId = 'neon_x_one') {
    const pool = CARS.filter((c) => c.id !== playerCarId);
    for (let i = 0; i < count; i++) {
      const carDef = pool[(i * 2) % pool.length];
      const visual = buildCarMesh(carDef, {
        color: carDef.defaultColor,
        finish: 'metallic',
        rims: carDef.defaultRims,
        spoiler: carDef.defaultSpoiler,
        decal: 'side_slash'
      }, false);

      const s = (16 + i * 9) % this.track.totalLength;
      const laneOffset = i % 2 === 0 ? -3.4 : 3.4;
      const pt = this.track.getPointAtS(s, laneOffset);
      visual.root.position.copy(pt.pos);
      this.scene.add(visual.root);

      const baseTopMs = (carDef.stats.topSpeedKmh / 3.6) * (0.76 + difficulty * 0.24 + (i % 3) * 0.025);
      this.rivals.push({
        id: `rival_${i}`,
        name: carDef.name,
        carDef,
        visual,
        s,
        lap: 1,
        totalProgress: s,
        laneOffset,
        targetLaneOffset: laneOffset,
        speedMs: 0,
        maxSpeedMs: baseTopMs,
        nitroTimer: 0,
        position: pt.pos.clone(),
        yaw: Math.atan2(pt.tangent.x, pt.tangent.z),
        finished: false,
        finishTime: 0
      });
    }
  }

  spawnTraffic(count = 10) {
    const colors = ['#64748b', '#334155', '#94a3b8', '#475569', '#1e293b'];
    const baseDef = CARS[1];
    for (let i = 0; i < count; i++) {
      const visual = buildCarMesh(baseDef, {
        color: colors[i % colors.length],
        finish: 'gloss',
        spoiler: 'stock',
        decal: 'none'
      }, true);

      const s = ((i + 1) / (count + 1)) * this.track.totalLength;
      const laneOffset = i % 2 === 0 ? -5.8 : 5.8;
      const pt = this.track.getPointAtS(s, laneOffset);
      visual.root.position.copy(pt.pos);
      this.scene.add(visual.root);

      this.traffic.push({
        visual,
        s,
        laneOffset,
        speedMs: 16 + (i % 4) * 3.5, // ~58-95 km/h cruising traffic
        position: pt.pos.clone(),
        yaw: Math.atan2(pt.tangent.x, pt.tangent.z)
      });
    }
  }

  update(dt, playerPhysics, raceActive, targetLaps, elapsedSec, sound, effects) {
    const totalLen = this.track.totalLength;

    // Update AI Rivals
    for (const r of this.rivals) {
      if (raceActive && !r.finished) {
        // Rubber-banding within fair bounds so races stay exciting
        const gap = playerPhysics.totalProgress - r.totalProgress;
        let paceFactor = 1.0;
        if (gap > 90) paceFactor = 1.12;
        else if (gap < -110) paceFactor = 0.88;

        const targetSpd = r.maxSpeedMs * paceFactor;
        r.speedMs += (targetSpd - r.speedMs) * Math.min(1, dt * 1.4);

        // Overtaking avoidance around player or traffic
        const dsToPlayer = Math.abs((r.s - playerPhysics.lastTrackInfo.s + totalLen) % totalLen);
        if (dsToPlayer < 16 && Math.abs(r.laneOffset - playerPhysics.lastTrackInfo.lateralOffset) < 2.6) {
          r.targetLaneOffset = playerPhysics.lastTrackInfo.lateralOffset > 0 ? -4.2 : 4.2;
        }
        r.laneOffset += (r.targetLaneOffset - r.laneOffset) * Math.min(1, dt * 2.2);

        const prevS = r.s;
        r.s = (r.s + r.speedMs * dt) % totalLen;
        if (r.s < prevS) {
          r.lap += 1;
        }
        r.totalProgress += r.speedMs * dt;

        if (r.lap > targetLaps) {
          r.finished = true;
          r.finishTime = elapsedSec;
        }
      }

      const pt = this.track.getPointAtS(r.s, r.laneOffset);
      const ramp = this.track.getRampHeightAt(r.s, r.laneOffset);
      r.position.copy(pt.pos);
      r.position.y += ramp.height;
      r.yaw = Math.atan2(pt.tangent.x, pt.tangent.z);
      r.visual.root.position.copy(r.position);
      r.visual.root.rotation.set(0, r.yaw, 0);
      r.visual.updateWheels(r.speedMs, 0, dt);

      // Rival-to-player soft bump collision (never locks player)
      this.resolveCarBump(playerPhysics, r.position, 2.3, sound, effects);
    }

    // Update Traffic Vehicles
    for (const t of this.traffic) {
      t.s = (t.s + t.speedMs * dt) % totalLen;
      const pt = this.track.getPointAtS(t.s, t.laneOffset);
      t.position.copy(pt.pos);
      t.yaw = Math.atan2(pt.tangent.x, pt.tangent.z);
      t.visual.root.position.copy(t.position);
      t.visual.root.rotation.set(0, t.yaw, 0);
      t.visual.updateWheels(t.speedMs, 0, dt);

      this.resolveCarBump(playerPhysics, t.position, 2.4, sound, effects);
    }
  }

  resolveCarBump(player, otherPos, minDist, sound, effects) {
    const dx = player.position.x - otherPos.x;
    const dz = player.position.z - otherPos.z;
    const dy = Math.abs(player.position.y - otherPos.y);
    if (dy > 2.0) return;

    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist && distSq > 0.0001) {
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const nz = dz / dist;
      const push = minDist - dist + 0.12;
      player.position.x += nx * push;
      player.position.z += nz * push;

      // Soft arcade impact velocity nudge + speed reduction
      player.velocity.x = player.velocity.x * 0.82 + nx * 7.5;
      player.velocity.z = player.velocity.z * 0.82 + nz * 7.5;

      if (player.collisionCooldown <= 0) {
        player.collisionCooldown = 0.3;
        player.cameraShake = 0.45;
        if (sound) sound.playCollision(0.75);
        if (effects) {
          effects.emit(
            new THREE.Vector3(otherPos.x + nx * 1.1, otherPos.y + 0.6, otherPos.z + nz * 1.1),
            new THREE.Vector3(nx * 4, 3.5, nz * 4),
            0xff9f1c,
            0.6,
            0.35,
            1.5
          );
        }
      }
    }
  }

  getPlayerRank(playerTotalProgress) {
    let rank = 1;
    for (const r of this.rivals) {
      if (r.totalProgress > playerTotalProgress) rank++;
    }
    return rank;
  }
}
