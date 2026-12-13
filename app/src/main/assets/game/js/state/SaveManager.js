import { CARS } from '../data/cars.js';

const SAVE_KEY = 'neon_legends_save_v1';

function createDefaultSave() {
  const unlockedCars = {};
  const upgrades = {};
  const custom = {};

  for (const car of CARS) {
    unlockedCars[car.id] = !!car.unlockedByDefault;
    upgrades[car.id] = {
      engine: 0,
      turbo: 0,
      nitro: 0,
      handling: 0,
      brakes: 0,
      tyres: 0
    };
    custom[car.id] = {
      color: car.defaultColor,
      finish: 'metallic',
      rims: car.defaultRims,
      spoiler: car.defaultSpoiler,
      decal: 'none'
    };
  }

  return {
    version: 1,
    coins: 2500,
    xp: 0,
    level: 1,
    selectedCarId: 'neon_x_one',
    unlockedCars,
    upgrades,
    custom,
    completedMissions: {},
    bestLapTimes: {},
    bestDriftScores: {},
    bestStuntScores: {},
    claimedRunIds: [],
    lastDailyClaimDay: '',
    stats: {
      racesCompleted: 0,
      wins: 0,
      totalDriftPts: 0,
      longestJumpM: 0
    },
    settings: {
      graphics: 'auto',
      musicVol: 0.55,
      engineVol: 0.78,
      sfxVol: 0.85,
      steerSensitivity: 1.0,
      timeOfDay: 'auto',
      weather: 'clear'
    }
  };
}

export class SaveManager {
  constructor() {
    this.data = this.load();
  }

  load() {
    const fallback = createDefaultSave();
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return fallback;

      const merged = {
        ...fallback,
        ...parsed,
        unlockedCars: { ...fallback.unlockedCars, ...(parsed.unlockedCars || {}) },
        upgrades: { ...fallback.upgrades },
        custom: { ...fallback.custom },
        completedMissions: { ...(parsed.completedMissions || {}) },
        bestLapTimes: { ...(parsed.bestLapTimes || {}) },
        bestDriftScores: { ...(parsed.bestDriftScores || {}) },
        bestStuntScores: { ...(parsed.bestStuntScores || {}) },
        claimedRunIds: Array.isArray(parsed.claimedRunIds) ? parsed.claimedRunIds.slice(-120) : [],
        stats: { ...fallback.stats, ...(parsed.stats || {}) },
        settings: { ...fallback.settings, ...(parsed.settings || {}) }
      };

      for (const car of CARS) {
        merged.upgrades[car.id] = {
          ...fallback.upgrades[car.id],
          ...((parsed.upgrades && parsed.upgrades[car.id]) || {})
        };
        merged.custom[car.id] = {
          ...fallback.custom[car.id],
          ...((parsed.custom && parsed.custom[car.id]) || {})
        };
      }

      // Sanity validation
      merged.coins = Math.max(0, Math.floor(Number(merged.coins) || 0));
      merged.xp = Math.max(0, Math.floor(Number(merged.xp) || 0));
      merged.level = Math.max(1, Math.floor(merged.xp / 500) + 1);
      if (merged.selectedCarId === 'vortex_gtr' || !merged.unlockedCars[merged.selectedCarId]) {
        merged.selectedCarId = 'neon_x_one';
      }
      return merged;
    } catch (_err) {
      return fallback;
    }
  }

  save() {
    try {
      this.data.level = Math.max(1, Math.floor(this.data.xp / 500) + 1);
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch (_err) {
      // Ignore storage quota errors cleanly
    }
  }

  isCarUnlocked(carId) {
    return !!this.data.unlockedCars[carId];
  }

  purchaseCar(car) {
    if (this.isCarUnlocked(car.id)) return { ok: true, reason: 'already_owned' };
    if (this.data.coins < car.price) return { ok: false, reason: 'insufficient_coins' };
    this.data.coins -= car.price;
    this.data.unlockedCars[car.id] = true;
    this.data.selectedCarId = car.id;
    this.save();
    return { ok: true };
  }

  selectCar(carId) {
    if (!this.isCarUnlocked(carId)) return false;
    this.data.selectedCarId = carId;
    this.save();
    return true;
  }

  getUpgradeCost(currentLevel) {
    return 450 + currentLevel * 400;
  }

  upgradePart(carId, partKey) {
    if (!this.isCarUnlocked(carId)) return { ok: false, reason: 'locked' };
    const current = this.data.upgrades[carId]?.[partKey] ?? 0;
    if (current >= 5) return { ok: false, reason: 'maxed' };
    const cost = this.getUpgradeCost(current);
    if (this.data.coins < cost) return { ok: false, reason: 'insufficient_coins' };
    this.data.coins -= cost;
    this.data.upgrades[carId][partKey] = current + 1;
    this.save();
    return { ok: true, newLevel: current + 1 };
  }

  setCustomization(carId, patch) {
    this.data.custom[carId] = {
      ...this.data.custom[carId],
      ...patch
    };
    this.save();
  }

  claimRunReward(runId, coins, xp, meta = {}) {
    if (!runId || this.data.claimedRunIds.includes(runId)) {
      return { granted: false, duplicate: true };
    }
    this.data.claimedRunIds.push(runId);
    if (this.data.claimedRunIds.length > 150) {
      this.data.claimedRunIds = this.data.claimedRunIds.slice(-120);
    }

    let safeCoins = Math.max(0, Math.floor(coins));
    let safeXp = Math.max(0, Math.floor(xp));

    // Prevent full duplicate career bonus if mission was already completed earlier
    if (meta.missionId) {
      const prev = this.data.completedMissions[meta.missionId];
      if (meta.missionSuccess) {
        if (prev && prev.completed) {
          safeCoins = Math.round(safeCoins * 0.35);
          safeXp = Math.round(safeXp * 0.35);
        }
        this.data.completedMissions[meta.missionId] = {
          completed: true,
          stars: Math.max(prev?.stars || 0, meta.stars || 1)
        };
        if (meta.unlockCarId && !this.data.unlockedCars[meta.unlockCarId]) {
          this.data.unlockedCars[meta.unlockCarId] = true;
        }
      }
    }

    this.data.coins += safeCoins;
    this.data.xp += safeXp;
    this.data.stats.racesCompleted += 1;
    if (meta.won) this.data.stats.wins += 1;
    if (meta.driftTotal) this.data.stats.totalDriftPts += Math.round(meta.driftTotal);
    if (meta.longestJumpM && meta.longestJumpM > this.data.stats.longestJumpM) {
      this.data.stats.longestJumpM = Math.round(meta.longestJumpM * 10) / 10;
    }

    if (meta.trackId && meta.bestLapSec > 0) {
      const prevBest = this.data.bestLapTimes[meta.trackId];
      if (!prevBest || meta.bestLapSec < prevBest) {
        this.data.bestLapTimes[meta.trackId] = meta.bestLapSec;
      }
    }
    if (meta.trackId && meta.driftTotal > 0) {
      const prevDrift = this.data.bestDriftScores[meta.trackId] || 0;
      if (meta.driftTotal > prevDrift) {
        this.data.bestDriftScores[meta.trackId] = Math.round(meta.driftTotal);
      }
    }
    if (meta.trackId && meta.stuntTotal > 0) {
      const prevStunt = this.data.bestStuntScores[meta.trackId] || 0;
      if (meta.stuntTotal > prevStunt) {
        this.data.bestStuntScores[meta.trackId] = Math.round(meta.stuntTotal);
      }
    }

    this.save();
    return { granted: true, coins: safeCoins, xp: safeXp };
  }

  claimDailyReward() {
    const today = new Date().toISOString().slice(0, 10);
    if (this.data.lastDailyClaimDay === today) {
      return { ok: false, reason: 'already_claimed', coins: 0 };
    }
    const reward = 1000 + Math.min(2000, this.data.level * 150);
    this.data.lastDailyClaimDay = today;
    this.data.coins += reward;
    this.data.xp += 120;
    this.save();
    return { ok: true, coins: reward };
  }

  resetAll() {
    this.data = createDefaultSave();
    this.save();
  }
}
