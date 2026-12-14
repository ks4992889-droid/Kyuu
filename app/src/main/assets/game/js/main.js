import * as THREE from '../vendor/three.module.min.js';
import {
  CARS,
  DECAL_STYLES,
  PAINT_COLORS,
  PAINT_FINISHES,
  RIM_STYLES,
  SPOILER_STYLES,
  UPGRADE_KEYS,
  computeEffectiveCarStats,
  getCarById
} from './data/cars.js';
import { TRACKS, getTrackById } from './data/tracks.js';
import { TIME_MODES, WEATHER_MODES } from './data/weather.js';
import { CAREER_MISSIONS } from './data/career.js';
import { SaveManager } from './state/SaveManager.js';
import { GraphicsManager } from './engine/GraphicsManager.js';
import { SoundEngine } from './audio/SoundEngine.js';
import { buildCarMesh } from './graphics/CarFactory.js';
import { buildShowroomScene, createStudioEnvTexture } from './graphics/ShowroomBuilder.js';
import { TrackWorld } from './graphics/TrackBuilder.js';
import { EffectsManager } from './graphics/EffectsManager.js';
import { VehiclePhysics } from './physics/VehiclePhysics.js';
import { TrafficAndRivalsManager } from './entities/TrafficAndRivals.js';
import { InputManager } from './input/InputManager.js';
import { CameraRig } from './camera/CameraRig.js';

function formatTime(sec) {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

class NeonLegendsApp {
  constructor() {
    this.save = new SaveManager();
    this.sound = new SoundEngine();
    this.input = new InputManager();

    this.canvas = document.getElementById('game-canvas');
    this.graphics = null;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.2, 1600);
    this.cameraRig = new CameraRig(this.camera);
    this.envTexture = null;

    this.screenState = 'loading'; // 'menu' | 'garage' | 'racing'
    this.paused = false;
    this.clock = new THREE.Clock();
    this.menuTime = 0;

    // Showcase state
    this.showroomGroup = null;
    this.showcaseCar = null;
    this.garageSelectedCarId = this.save.data.selectedCarId;
    this.garageTab = 'overview';

    // Active race state
    this.raceContext = null;
    this.setupMode = 'race';
    this.selectedTrackId = TRACKS[0].id;
    this.selectedMissionId = CAREER_MISSIONS[0].id;
    this.selectedTimeMode = this.save.data.settings.timeOfDay || 'auto';
    this.selectedWeatherMode = this.save.data.settings.weather || 'clear';

    // Bind global Android Native bridge hooks
    window.NeonApp = {
      onAppPause: () => this.onAppPause(),
      onAppResume: () => this.onAppResume(),
      handleBack: () => this.handleBack()
    };

    this.bindUI();
    this.initEngine();
  }

  setLoadingProgress(pct, label) {
    const bar = document.getElementById('loading-bar');
    const st = document.getElementById('loading-status');
    if (bar) bar.style.width = `${pct}%`;
    if (st) st.textContent = label;
    if (window.NeonBridge && typeof window.NeonBridge.reportLoadProgress === 'function') {
      window.NeonBridge.reportLoadProgress(pct / 100);
    }
  }

  initEngine() {
    try {
      this.setLoadingProgress(25, 'Checking WebGL hardware pipeline...');
      this.graphics = new GraphicsManager(
        this.canvas,
        (msg) => this.showFatalError(msg),
        () => {
          this.graphics.handleResize(this.camera);
        }
      );

      this.graphics.setQualityMode(this.save.data.settings.graphics || 'auto');
      this.sound.setVolumes({
        music: this.save.data.settings.musicVol,
        engine: this.save.data.settings.engineVol,
        sfx: this.save.data.settings.sfxVol
      });
      this.input.sensitivity = this.save.data.settings.steerSensitivity || 1.0;

      this.setLoadingProgress(55, 'Generating studio reflections...');
      this.envTexture = createStudioEnvTexture(this.graphics.renderer);

      this.setLoadingProgress(85, 'Preparing 3D showroom...');
      this.enterMenuShowroom();

      window.addEventListener('resize', () => this.graphics.handleResize(this.camera));
      window.addEventListener('orientationchange', () => {
        setTimeout(() => this.graphics.handleResize(this.camera), 120);
      });

      // Unlock Web Audio on first user touch/click
      const unlockOnce = () => {
        this.sound.unlock();
      };
      window.addEventListener('pointerdown', unlockOnce, { passive: true });
      window.addEventListener('keydown', unlockOnce, { passive: true });

      this.setLoadingProgress(100, 'Ready to race');
      document.getElementById('loading-screen').classList.add('hidden');
      document.getElementById('error-screen').classList.add('hidden');

      if (window.NeonBridge && typeof window.NeonBridge.notifyGameReady === 'function') {
        window.NeonBridge.notifyGameReady();
      }

      this.clock.start();
      this.animate();
    } catch (err) {
      const msg = err?.message || 'Unknown 3D initialization error.';
      this.showFatalError(msg);
      if (window.NeonBridge && typeof window.NeonBridge.notifyRenderError === 'function') {
        window.NeonBridge.notifyRenderError(msg);
      }
    }
  }

  showFatalError(msg) {
    document.getElementById('loading-screen').classList.add('hidden');
    document.getElementById('error-detail').textContent = msg;
    document.getElementById('error-screen').classList.remove('hidden');
  }

  clearScene() {
    while (this.scene.children.length > 0) {
      const child = this.scene.children[0];
      this.scene.remove(child);
      this.graphics.disposeSceneObjects(child);
    }
  }

  enterMenuShowroom() {
    this.cleanupRace();
    this.screenState = 'menu';
    this.sound.setRacingActive(false);

    this.clearScene();
    this.graphics.applyEnvironmentExposure(null);
    const { group } = buildShowroomScene(this.scene, this.envTexture, this.graphics.getProfile());
    this.showroomGroup = group;

    const activeCar = getCarById(this.save.data.selectedCarId);
    const custom = this.save.data.custom[activeCar.id];
    this.showcaseCar = buildCarMesh(activeCar, custom, false);
    this.showcaseCar.root.position.set(0, 0.14, 0);
    this.scene.add(this.showcaseCar.root);

    this.refreshMenuUI();
    this.showLayer('main-menu');
  }

  enterGarage() {
    this.sound.playUi('click');
    this.screenState = 'garage';
    this.garageSelectedCarId = this.save.data.selectedCarId;
    const leftPanel = document.getElementById('garage-left-panel');
    const toggleBtn = document.getElementById('btn-toggle-garage-panel');
    if (leftPanel) leftPanel.classList.remove('collapsed');
    if (toggleBtn) toggleBtn.textContent = 'HIDE UI';
    document.querySelectorAll('.cam-preset').forEach((b) => {
      b.classList.toggle('active', b.dataset.cam === 'threeQuarter');
    });
    const car = getCarById(this.garageSelectedCarId);
    this.cameraRig.frameCar(car);
    this.cameraRig.setGaragePreset('threeQuarter');
    this.rebuildGarageCarMesh();
    this.renderGarageUI();
    this.showLayer('garage-screen');
  }

  rebuildGarageCarMesh() {
    if (this.showcaseCar) {
      this.scene.remove(this.showcaseCar.root);
      this.graphics.disposeSceneObjects(this.showcaseCar.root);
    }
    const car = getCarById(this.garageSelectedCarId);
    this.cameraRig.frameCar(car);
    const custom = this.save.data.custom[car.id];
    this.showcaseCar = buildCarMesh(car, custom, false);
    this.showcaseCar.root.position.set(0, 0.14, 0);
    this.scene.add(this.showcaseCar.root);

    // Preserve showroom animation toggle state across car custom reloads
    const doorsBtn = document.getElementById('btn-anim-doors');
    const lightsBtn = document.getElementById('btn-anim-lights');
    const wheelsBtn = document.getElementById('btn-anim-wheels');
    if (typeof this.showcaseCar.setDoorsOpen === 'function') {
      if (doorsBtn) {
        doorsBtn.classList.remove('hidden');
        this.showcaseCar.setDoorsOpen(doorsBtn.classList.contains('active'));
      }
      if (lightsBtn) {
        lightsBtn.classList.remove('hidden');
        this.showcaseCar.setLightsEnabled(lightsBtn.classList.contains('active'));
      }
    } else {
      if (doorsBtn) {
        doorsBtn.classList.add('hidden');
        doorsBtn.classList.remove('active');
      }
      if (lightsBtn) lightsBtn.classList.add('hidden');
    }
    this.garageWheelSpin = !!(wheelsBtn && wheelsBtn.classList.contains('active'));
    if (typeof this.showcaseCar.setShowroomWheelSpin === 'function') {
      this.showcaseCar.setShowroomWheelSpin(this.garageWheelSpin);
    }
  }

  showLayer(id) {
    for (const lid of ['main-menu', 'garage-screen', 'race-hud']) {
      const el = document.getElementById(lid);
      if (el) el.classList.toggle('hidden', lid !== id);
    }
  }

  refreshMenuUI() {
    const car = getCarById(this.save.data.selectedCarId);
    const stats = computeEffectiveCarStats(car, this.save.data.upgrades[car.id]);
    document.getElementById('hud-coins').textContent = this.save.data.coins.toLocaleString();
    document.getElementById('hud-player-level').textContent = this.save.data.level;
    document.getElementById('menu-car-name').textContent = car.name;
    document.getElementById('menu-car-class').textContent = `${car.carClass} • PR ${stats.pr}`;
  }

  renderGarageUI() {
    const car = getCarById(this.garageSelectedCarId);
    const unlocked = this.save.isCarUnlocked(car.id);
    const selected = this.save.data.selectedCarId === car.id;
    const upgrades = this.save.data.upgrades[car.id];
    const custom = this.save.data.custom[car.id];
    const eff = computeEffectiveCarStats(car, upgrades);

    document.getElementById('garage-coins').textContent = this.save.data.coins.toLocaleString();
    document.getElementById('garage-car-class-badge').textContent = car.carClass;
    document.getElementById('garage-pr-badge').textContent = `PR ${eff.pr}`;
    document.getElementById('garage-car-title').textContent = car.name;
    document.getElementById('garage-car-desc').textContent = car.desc;

    // Stats bars
    const statItems = [
      ['TOP SPEED', Math.min(100, (eff.topSpeedKmh / 430) * 100), `${eff.topSpeedKmh} KM/H`],
      ['ACCEL', Math.min(100, eff.accel * 95), `${Math.round(eff.accel * 100)}`],
      ['HANDLING', Math.min(100, eff.handling * 95), `${Math.round(eff.handling * 100)}`],
      ['NITRO', Math.min(100, eff.nitroPower * 92), `${Math.round(eff.nitroPower * 100)}`],
      ['DRIFT', Math.min(100, eff.driftFactor * 95), `${Math.round(eff.driftFactor * 100)}`]
    ];
    document.getElementById('garage-stats-grid').innerHTML = statItems.map(([lbl, pct, val]) => `
      <div class="stat-row">
        <span class="stat-row-lbl">${lbl}</span>
        <div class="stat-bar-bg"><div class="stat-bar-fill" style="width:${pct.toFixed(0)}%"></div></div>
        <span>${val}</span>
      </div>
    `).join('');

    // Tab content
    const tabEl = document.getElementById('garage-tab-content');
    if (this.garageTab === 'overview') {
      tabEl.innerHTML = `
        <div class="upgrade-row"><span>Class</span><strong>${car.carClass}</strong></div>
        <div class="upgrade-row"><span>Performance Rating</span><strong>PR ${eff.pr}</strong></div>
        <div class="upgrade-row"><span>Curb Weight</span><strong>${eff.weightKg} KG</strong></div>
        <div class="upgrade-row"><span>Bodywork</span><strong>Sculpted Lofted PBR</strong></div>
      `;
    } else if (this.garageTab === 'upgrades') {
      tabEl.innerHTML = UPGRADE_KEYS.map((u) => {
        const lvl = upgrades[u.id] || 0;
        const maxed = lvl >= 5;
        const cost = this.save.getUpgradeCost(lvl);
        const canBuy = unlocked && !maxed && this.save.data.coins >= cost;
        return `
          <div class="upgrade-row">
            <div>
              <strong>${u.name}</strong> <span style="color:#00e5ff">LV ${lvl}/5</span>
              <div style="font-size:9px;color:#c8d2e0">${u.desc}</div>
            </div>
            <button class="opt-chip ${canBuy ? 'active' : ''}" data-upg="${u.id}" ${(!unlocked || maxed || !canBuy) ? 'disabled' : ''}>
              ${maxed ? 'MAX' : `${cost} CR`}
            </button>
          </div>
        `;
      }).join('');
      tabEl.querySelectorAll('[data-upg]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = this.save.upgradePart(car.id, btn.dataset.upg);
          if (res.ok) {
            this.sound.playUi('start');
            this.renderGarageUI();
          }
        });
      });
    } else {
      tabEl.innerHTML = `
        <div class="custom-group">
          <div style="font-weight:800;margin-bottom:4px">BODY PAINT</div>
          <div class="swatch-row">
            ${PAINT_COLORS.map((p) => `<button class="swatch ${custom.color === p.hex ? 'active' : ''}" style="background:${p.hex}" data-color="${p.hex}" title="${p.name}"></button>`).join('')}
          </div>
        </div>
        <div class="custom-group">
          <div style="font-weight:800;margin-bottom:4px">FINISH</div>
          <div class="option-chips">
            ${PAINT_FINISHES.map((f) => `<button class="opt-chip ${custom.finish === f.id ? 'active' : ''}" data-finish="${f.id}">${f.name}</button>`).join('')}
          </div>
        </div>
        <div class="custom-group">
          <div style="font-weight:800;margin-bottom:4px">RIMS</div>
          <div class="option-chips">
            ${RIM_STYLES.map((r) => `<button class="opt-chip ${custom.rims === r.id ? 'active' : ''}" data-rim="${r.id}">${r.name}</button>`).join('')}
          </div>
        </div>
        <div class="custom-group">
          <div style="font-weight:800;margin-bottom:4px">SPOILER</div>
          <div class="option-chips">
            ${SPOILER_STYLES.map((s) => `<button class="opt-chip ${custom.spoiler === s.id ? 'active' : ''}" data-spoiler="${s.id}">${s.name}</button>`).join('')}
          </div>
        </div>
        <div class="custom-group">
          <div style="font-weight:800;margin-bottom:4px">DECAL</div>
          <div class="option-chips">
            ${DECAL_STYLES.map((d) => `<button class="opt-chip ${custom.decal === d.id ? 'active' : ''}" data-decal="${d.id}">${d.name}</button>`).join('')}
          </div>
        </div>
      `;

      const applyPatch = (patch) => {
        if (!unlocked) return;
        this.sound.playUi('click');
        this.save.setCustomization(car.id, patch);
        this.rebuildGarageCarMesh();
        this.renderGarageUI();
      };
      tabEl.querySelectorAll('[data-color]').forEach((b) => b.addEventListener('click', () => applyPatch({ color: b.dataset.color })));
      tabEl.querySelectorAll('[data-finish]').forEach((b) => b.addEventListener('click', () => applyPatch({ finish: b.dataset.finish })));
      tabEl.querySelectorAll('[data-rim]').forEach((b) => b.addEventListener('click', () => applyPatch({ rims: b.dataset.rim })));
      tabEl.querySelectorAll('[data-spoiler]').forEach((b) => b.addEventListener('click', () => applyPatch({ spoiler: b.dataset.spoiler })));
      tabEl.querySelectorAll('[data-decal]').forEach((b) => b.addEventListener('click', () => applyPatch({ decal: b.dataset.decal })));
    }

    // Action button & unlock status
    const actionBtn = document.getElementById('btn-garage-action');
    const raceBtn = document.getElementById('btn-garage-race');
    const unlockInfo = document.getElementById('garage-unlock-info');

    if (unlocked) {
      unlockInfo.textContent = selected ? 'ACTIVE VEHICLE READY' : 'OWNED IN YOUR GARAGE';
      actionBtn.textContent = selected ? 'SELECTED' : 'SELECT VEHICLE';
      actionBtn.disabled = selected;
      raceBtn.disabled = false;
    } else {
      const canAfford = this.save.data.coins >= car.price;
      unlockInfo.textContent = `LOCKED • PRICE: ${car.price.toLocaleString()} CR`;
      actionBtn.textContent = canAfford ? `PURCHASE (${car.price.toLocaleString()} CR)` : `NEED ${car.price.toLocaleString()} CR`;
      actionBtn.disabled = !canAfford;
      raceBtn.disabled = true;
    }

    // Car strip
    const strip = document.getElementById('garage-car-strip');
    strip.innerHTML = CARS.map((c) => {
      const owned = this.save.isCarUnlocked(c.id);
      const isAct = c.id === this.garageSelectedCarId;
      return `
        <button class="car-chip ${isAct ? 'active' : ''}" data-carid="${c.id}">
          <div class="car-chip-name">${c.name}</div>
          <div class="car-chip-meta">${owned ? (this.save.data.selectedCarId === c.id ? 'ACTIVE' : 'OWNED') : `${c.price.toLocaleString()} CR`}</div>
        </button>
      `;
    }).join('');
    strip.querySelectorAll('[data-carid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.playUi('click');
        this.garageSelectedCarId = btn.dataset.carid;
        this.rebuildGarageCarMesh();
        this.renderGarageUI();
      });
    });
  }

  openModeSetup(mode) {
    this.sound.playUi('click');
    this.setupMode = mode;
    const modal = document.getElementById('setup-modal');
    const kicker = document.getElementById('setup-modal-kicker');
    const title = document.getElementById('setup-modal-title');
    const body = document.getElementById('setup-modal-body');

    if (mode === 'career') {
      kicker.textContent = 'CHAMPIONSHIP LADDER';
      title.textContent = 'CAREER EVENTS (9 MISSIONS)';
      body.innerHTML = `<div class="career-grid">
        ${CAREER_MISSIONS.map((m, idx) => {
          const prevDone = idx === 0 || !!this.save.data.completedMissions[CAREER_MISSIONS[idx - 1].id]?.completed;
          const comp = this.save.data.completedMissions[m.id];
          const isSel = this.selectedMissionId === m.id;
          const tr = getTrackById(m.trackId);
          return `
            <button class="select-card ${isSel ? 'active' : ''} ${!prevDone ? 'locked' : ''}" data-mission="${m.id}" ${!prevDone ? 'disabled' : ''}>
              <span class="card-tag">EVENT ${m.order} • ${tr.name}</span>
              <strong>${m.title}</strong>
              <span style="font-size:11px;color:#c8d2e0">${m.targetDesc}</span>
              <span style="font-size:11px;color:#ffd166">+${m.rewardCoins.toLocaleString()} CR ${m.unlockCarId ? `• UNLOCK ${getCarById(m.unlockCarId).name}` : ''}</span>
              <span style="font-size:11px;color:#00e5ff">${comp?.completed ? `COMPLETED (${'★'.repeat(comp.stars)})` : (prevDone ? 'AVAILABLE' : 'LOCKED')}</span>
            </button>
          `;
        }).join('')}
      </div>`;
      body.querySelectorAll('[data-mission]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.sound.playUi('click');
          this.selectedMissionId = btn.dataset.mission;
          this.openModeSetup('career');
        });
      });
    } else {
      const labels = {
        free_drive: ['OPEN EXPLORATION', 'FREE DRIVE'],
        time_trial: ['SOLO HOTLAP', 'TIME TRIAL'],
        drift: ['SLIDE MASTERY', 'DRIFT CHALLENGE'],
        stunt: ['AIRBORNE RAMP RUN', 'STUNT CHALLENGE'],
        race: ['ARCADE CIRCUIT', 'QUICK RACE']
      };
      const [k, t] = labels[mode] || labels.race;
      kicker.textContent = k;
      title.textContent = `${t} — SELECT TRACK`;
      body.innerHTML = `<div class="track-grid">
        ${TRACKS.map((tr) => {
          const bestLap = this.save.data.bestLapTimes[tr.id];
          const bestDrift = this.save.data.bestDriftScores[tr.id];
          return `
            <button class="select-card ${this.selectedTrackId === tr.id ? 'active' : ''}" data-track="${tr.id}">
              <span class="card-tag">${tr.lengthLabel}</span>
              <strong>${tr.name}</strong>
              <span style="font-size:11px;color:#c8d2e0">${tr.subtitle}</span>
              <span style="font-size:10px;color:#00e5ff">Best Lap: ${bestLap ? formatTime(bestLap) : '--:--.-'} • Best Drift: ${bestDrift || 0}</span>
            </button>
          `;
        }).join('')}
      </div>`;
      body.querySelectorAll('[data-track]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.sound.playUi('click');
          this.selectedTrackId = btn.dataset.track;
          this.openModeSetup(mode);
        });
      });
    }

    // Dynamic Time of Day & Weather condition selector chips
    const envBlock = document.createElement('div');
    envBlock.className = 'env-selectors';
    envBlock.innerHTML = `
      <div class="env-group">
        <div class="env-group-lbl">TIME OF DAY</div>
        <div class="option-chips">
          ${TIME_MODES.map((tm) => `<button class="opt-chip ${this.selectedTimeMode === tm.id ? 'active' : ''}" data-time="${tm.id}">${tm.name}</button>`).join('')}
        </div>
      </div>
      <div class="env-group">
        <div class="env-group-lbl">WEATHER CONDITION</div>
        <div class="option-chips">
          ${WEATHER_MODES.map((wm) => `<button class="opt-chip ${this.selectedWeatherMode === wm.id ? 'active' : ''}" data-weather="${wm.id}">${wm.name}</button>`).join('')}
        </div>
      </div>
    `;
    body.appendChild(envBlock);

    envBlock.querySelectorAll('[data-time]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.playUi('click');
        this.selectedTimeMode = btn.dataset.time;
        this.save.data.settings.timeOfDay = this.selectedTimeMode;
        this.save.save();
        this.openModeSetup(mode);
      });
    });
    envBlock.querySelectorAll('[data-weather]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.playUi('click');
        this.selectedWeatherMode = btn.dataset.weather;
        this.save.data.settings.weather = this.selectedWeatherMode;
        this.save.save();
        this.openModeSetup(mode);
      });
    });

    modal.classList.remove('hidden');
  }

  startEventFromSetup() {
    document.getElementById('setup-modal').classList.add('hidden');
    if (this.setupMode === 'career') {
      const m = CAREER_MISSIONS.find((x) => x.id === this.selectedMissionId) || CAREER_MISSIONS[0];
      this.startRace({
        mode: m.mode,
        trackId: m.trackId,
        timeMode: this.selectedTimeMode,
        weatherMode: this.selectedWeatherMode,
        laps: m.laps || 2,
        timeLimitSec: m.timeLimitSec || 0,
        targetScore: m.targetScore || 0,
        targetDistanceM: m.targetDistanceM || 0,
        targetTimeSec: m.targetTimeSec || 0,
        rivalsCount: m.rivalsCount || (m.mode === 'race' ? 3 : 0),
        difficulty: m.difficulty || 0.8,
        mission: m
      });
    } else {
      this.startRace({
        mode: this.setupMode,
        trackId: this.selectedTrackId,
        timeMode: this.selectedTimeMode,
        weatherMode: this.selectedWeatherMode,
        laps: this.setupMode === 'time_trial' ? 2 : 2,
        timeLimitSec: (this.setupMode === 'drift' || this.setupMode === 'stunt') ? 80 : 0,
        targetScore: this.setupMode === 'drift' ? 4000 : this.setupMode === 'stunt' ? 2500 : 0,
        targetDistanceM: this.setupMode === 'stunt' ? 95 : 0,
        rivalsCount: this.setupMode === 'race' ? 3 : 0,
        difficulty: 0.82,
        mission: null
      });
    }
  }

  startRace(cfg) {
    this.cleanupRace();
    this.clearScene();
    this.screenState = 'racing';
    this.paused = false;
    this.input.clearAll();

    const trackDef = getTrackById(cfg.trackId);
    const trackWorld = new TrackWorld(trackDef);
    const profile = this.graphics.getProfile();
    const timeMode = cfg.timeMode || this.selectedTimeMode || 'auto';
    const weatherMode = cfg.weatherMode || this.selectedWeatherMode || 'clear';
    trackWorld.buildScene(this.scene, this.envTexture, profile, timeMode, weatherMode);
    const envLighting = trackWorld.envLighting;
    this.graphics.applyEnvironmentExposure(envLighting);

    const carDef = getCarById(this.save.data.selectedCarId);
    const custom = this.save.data.custom[carDef.id];
    const effStats = computeEffectiveCarStats(carDef, this.save.data.upgrades[carDef.id]);
    const carVisual = buildCarMesh(carDef, custom, false);
    const needsHeadlights = envLighting.effectiveTime !== 'day' || envLighting.isRain || trackDef.environmentType === 'tunnel';
    if (typeof carVisual.setHeadlightBeams === 'function') {
      carVisual.setHeadlightBeams(needsHeadlights, profile.envDetail >= 0.8);
    }
    this.scene.add(carVisual.root);

    const physics = new VehiclePhysics(carDef, effStats, trackWorld, envLighting);
    physics.placeOnGrid(4, 0);
    carVisual.root.position.copy(physics.position);
    carVisual.root.rotation.set(0, physics.yaw, 0);

    const effects = new EffectsManager(
      this.scene,
      Math.floor(140 * profile.particleScale),
      { isRain: envLighting.isRain, particleScale: profile.particleScale }
    );
    const trafficAndRivals = new TrafficAndRivalsManager(this.scene, trackWorld);
    if (cfg.rivalsCount > 0) {
      trafficAndRivals.spawnRivals(cfg.rivalsCount, cfg.difficulty, carDef.id);
    }
    trafficAndRivals.spawnTraffic(cfg.mode === 'time_trial' ? 4 : 9);

    this.cameraRig.snapToCar(physics);
    this.sound.setEngineProfile(carDef.soundProfile);
    this.sound.setRacingActive(true);

    const runId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    this.raceContext = {
      cfg,
      runId,
      trackWorld,
      envLighting,
      profile,
      carDef,
      carVisual,
      physics,
      effects,
      trafficAndRivals,
      countdown: cfg.mode === 'free_drive' ? 0 : 3.2,
      lastCountdownInt: 4,
      elapsedSec: 0,
      lapStartSec: 0,
      bestLapSec: 0,
      lastTrackedLap: 1,
      finished: false,
      stuntBannerTimer: 0
    };

    document.getElementById('pause-modal').classList.add('hidden');
    document.getElementById('results-modal').classList.add('hidden');
    document.getElementById('stuck-prompt').classList.add('hidden');
    const envBadge = document.getElementById('hud-env-badge');
    if (envBadge) {
      envBadge.textContent = `${envLighting.effectiveTime.toUpperCase()} • ${envLighting.isRain ? 'RAIN' : 'CLEAR'}`;
    }
    this.showLayer('race-hud');
    this.updateHudLayoutForMode(cfg);
  }

  updateHudLayoutForMode(cfg) {
    document.getElementById('hud-pos-box').classList.toggle('hidden', cfg.rivalsCount === 0);
    document.getElementById('hud-lap-box').classList.toggle('hidden', cfg.mode === 'free_drive' || cfg.mode === 'drift' || cfg.mode === 'stunt');
    const objBox = document.getElementById('hud-objective-box');
    if (cfg.mode === 'drift') {
      objBox.classList.remove('hidden');
      document.getElementById('hud-obj-label').textContent = 'DRIFT TARGET';
      document.getElementById('hud-obj-val').textContent = `${cfg.targetScore}`;
    } else if (cfg.mode === 'stunt') {
      objBox.classList.remove('hidden');
      document.getElementById('hud-obj-label').textContent = 'STUNT TARGET';
      document.getElementById('hud-obj-val').textContent = `${cfg.targetScore}`;
    } else if (cfg.mode === 'free_drive') {
      objBox.classList.remove('hidden');
      document.getElementById('hud-obj-label').textContent = 'MODE';
      document.getElementById('hud-obj-val').textContent = 'FREE DRIVE';
    } else {
      objBox.classList.add('hidden');
    }
    document.getElementById('btn-hud-camera').textContent = `CAM: ${this.cameraRig.getModeName().toUpperCase()}`;
  }

  cleanupRace() {
    this.raceContext = null;
    document.getElementById('speed-lines')?.classList.add('hidden');
    document.getElementById('nitro-pulse-edge')?.classList.add('hidden');
    document.getElementById('hud-nitro-fill')?.classList.remove('boosting', 'perfect');
    document.querySelector('.telemetry-cluster')?.classList.remove('boosting');
    document.getElementById('ctrl-nitro')?.classList.remove('boosting');
  }

  pauseRace() {
    if (this.screenState !== 'racing' || !this.raceContext || this.raceContext.finished) return;
    this.paused = true;
    this.input.clearAll();
    this.sound.setRacingActive(false);
    document.getElementById('pause-modal').classList.remove('hidden');
  }

  resumeRace() {
    if (this.screenState !== 'racing') return;
    this.paused = false;
    this.sound.setRacingActive(true);
    document.getElementById('pause-modal').classList.add('hidden');
  }

  finishRace() {
    const rc = this.raceContext;
    if (!rc || rc.finished) return;
    rc.finished = true;
    this.input.clearAll();
    this.sound.setRacingActive(false);
    this.sound.playFinishFanfare();

    // Flush any active drift combo
    const p = rc.physics;
    const finalDrift = Math.round(p.totalDriftPts + p.currentDriftPts);
    const finalStunt = Math.round(p.totalStuntPts);
    const rank = rc.cfg.rivalsCount > 0 ? rc.trafficAndRivals.getPlayerRank(p.totalProgress) : 1;

    let success = true;
    let stars = 3;
    let headline = 'EVENT COMPLETE';

    if (rc.cfg.mode === 'race') {
      success = rank <= (rc.cfg.mission?.order === 1 ? 2 : 1);
      stars = rank === 1 ? 3 : rank === 2 ? 2 : 1;
      headline = rank === 1 ? '1ST PLACE VICTORY' : `FINISHED P${rank}`;
    } else if (rc.cfg.mode === 'time_trial') {
      const target = rc.cfg.targetTimeSec || 999;
      success = rc.elapsedSec <= target;
      stars = rc.elapsedSec <= target * 0.88 ? 3 : rc.elapsedSec <= target ? 2 : 1;
      headline = success ? 'RECORD TIME CLEARED' : 'TIME TRIAL COMPLETE';
    } else if (rc.cfg.mode === 'drift') {
      const tgt = rc.cfg.targetScore || 3500;
      success = finalDrift >= tgt;
      stars = finalDrift >= tgt * 1.4 ? 3 : finalDrift >= tgt ? 2 : 1;
      headline = success ? 'DRIFT TARGET CLEARED' : 'DRIFT SESSION COMPLETE';
    } else if (rc.cfg.mode === 'stunt') {
      const tgt = rc.cfg.targetScore || 2200;
      success = finalStunt >= tgt && p.longestJumpM >= (rc.cfg.targetDistanceM || 60);
      stars = success ? 3 : finalStunt >= tgt * 0.65 ? 2 : 1;
      headline = success ? 'STUNT CHALLENGE CLEARED' : 'STUNT RUN COMPLETE';
    }

    const baseCoins = rc.cfg.mission ? (success ? rc.cfg.mission.rewardCoins : Math.round(rc.cfg.mission.rewardCoins * 0.35))
      : Math.max(350, (4 - rank) * 320 + Math.round(finalDrift * 0.08) + Math.round(finalStunt * 0.1));
    const baseXp = rc.cfg.mission ? (success ? rc.cfg.mission.rewardXp : 100) : 180 + (4 - rank) * 60;

    const rewardResult = this.save.claimRunReward(rc.runId, baseCoins, baseXp, {
      missionId: rc.cfg.mission?.id,
      missionSuccess: success,
      stars,
      unlockCarId: success ? rc.cfg.mission?.unlockCarId : null,
      won: rank === 1,
      trackId: rc.cfg.trackId,
      bestLapSec: rc.bestLapSec,
      driftTotal: finalDrift,
      stuntTotal: finalStunt,
      longestJumpM: p.longestJumpM
    });

    document.getElementById('results-badge').textContent = rc.cfg.mission ? `CAREER EVENT ${rc.cfg.mission.order}` : getTrackById(rc.cfg.trackId).name;
    document.getElementById('results-title').textContent = headline;
    document.getElementById('results-stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);

    document.getElementById('results-stats').innerHTML = `
      <div class="res-line"><span>Total Time</span><strong>${formatTime(rc.elapsedSec)}</strong></div>
      <div class="res-line"><span>Best Lap</span><strong>${rc.bestLapSec > 0 ? formatTime(rc.bestLapSec) : '--:--.-'}</strong></div>
      <div class="res-line"><span>Drift Score</span><strong>${finalDrift.toLocaleString()}</strong></div>
      <div class="res-line"><span>Stunt Score / Max Jump</span><strong>${finalStunt.toLocaleString()} / ${Math.round(p.longestJumpM)}m</strong></div>
    `;

    const unlockTxt = (success && rc.cfg.mission?.unlockCarId)
      ? `<div class="res-line" style="color:#00e5ff"><span>Vehicle Unlocked</span><strong>${getCarById(rc.cfg.mission.unlockCarId).name}</strong></div>`
      : '';
    document.getElementById('results-rewards').innerHTML = rewardResult.granted
      ? `<div class="res-line"><span>Credits Earned</span><strong style="color:#ffd166">+${rewardResult.coins.toLocaleString()} CR</strong></div>
         <div class="res-line"><span>Driver XP</span><strong>+${rewardResult.xp} XP</strong></div>${unlockTxt}`
      : `<div class="res-line"><span>Reward Status</span><strong>Already Claimed</strong></div>`;

    document.getElementById('results-modal').classList.remove('hidden');
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(0.05, this.clock.getDelta() || 0.016);
    this.graphics.recordFrame(dt);

    if (this.screenState === 'menu') {
      this.menuTime += dt;
      if (this.showcaseCar) {
        this.showcaseCar.root.rotation.y = this.menuTime * 0.25;
        if (typeof this.showcaseCar.updateShowroomAnimations === 'function') {
          this.showcaseCar.updateShowroomAnimations(dt);
        }
      }
      this.cameraRig.updateMenuShowcase(this.menuTime);
    } else if (this.screenState === 'garage') {
      if (this.showcaseCar) {
        if (typeof this.showcaseCar.updateShowroomAnimations === 'function') {
          this.showcaseCar.updateShowroomAnimations(dt);
        } else if (this.garageWheelSpin) {
          this.showcaseCar.updateWheels(12.0, 0, dt);
        }
      }
      this.cameraRig.updateGarageOrbit(dt);
    } else if (this.screenState === 'racing' && this.raceContext && !this.paused) {
      this.stepRace(dt);
    }

    if (!this.graphics.contextLost && this.graphics.renderer) {
      this.graphics.renderer.render(this.scene, this.camera);
    }
  }

  stepRace(dt) {
    const rc = this.raceContext;
    const p = rc.physics;

    // Countdown handling
    if (rc.countdown > 0) {
      rc.countdown -= dt;
      const overlay = document.getElementById('countdown-overlay');
      const txt = document.getElementById('countdown-text');
      overlay.classList.remove('hidden');
      const ceil = Math.ceil(rc.countdown);
      if (ceil >= 1) {
        txt.textContent = String(ceil);
        if (ceil < rc.lastCountdownInt) {
          rc.lastCountdownInt = ceil;
          this.sound.playCountdown(false);
        }
      } else {
        txt.textContent = 'GO!';
        if (rc.lastCountdownInt !== 0) {
          rc.lastCountdownInt = 0;
          this.sound.playCountdown(true);
        }
      }
      this.cameraRig.updateRaceCamera(p, dt);
      rc.trafficAndRivals.update(dt, p, false, rc.cfg.laps, 0, this.sound, rc.effects);
      return;
    }

    document.getElementById('countdown-overlay').classList.add('hidden');
    if (rc.finished) return;

    rc.elapsedSec += dt;
    const ctrl = this.input.getControls(dt);
    p.step(dt, ctrl, rc.effects, this.sound, (banner) => {
      rc.stuntBannerTimer = 2.4;
      const el = document.getElementById('hud-stunt-banner');
      el.textContent = banner;
      el.classList.remove('hidden');
    });

    // Lap completion timing
    if (p.lap > rc.lastTrackedLap) {
      const lapDur = rc.elapsedSec - rc.lapStartSec;
      if (lapDur > 8 && (rc.bestLapSec === 0 || lapDur < rc.bestLapSec)) {
        rc.bestLapSec = lapDur;
      }
      rc.lapStartSec = rc.elapsedSec;
      rc.lastTrackedLap = p.lap;
    }

    // Visual car updates & Nitro / Rain VFX
    rc.carVisual.root.position.copy(p.position);
    rc.carVisual.root.rotation.order = 'YXZ';
    rc.carVisual.root.rotation.set(-p.airPitch, p.yaw, p.airRoll);
    rc.carVisual.updateWheels(p.speedMs, p.steerAngle, dt);
    rc.carVisual.setBrakeLights(ctrl.brake > 0.1 || ctrl.handbrake);
    rc.carVisual.setNitroFlames(
      p.nitroActive,
      p.perfectNitroActive ? 1.45 : 1.0,
      rc.profile.envDetail >= 0.7
    );

    if (p.nitroJustActivated) {
      this.sound.playNitroIgnite(p.perfectNitroActive);
      rc.effects.emitNitroShockwave(p.position, p.yaw, p.perfectNitroActive);
      const pulseEdge = document.getElementById('nitro-pulse-edge');
      if (pulseEdge) {
        pulseEdge.classList.remove('hidden');
        void pulseEdge.offsetWidth;
      }
    }
    if (p.nitroActive) {
      rc.effects.emitNitroTrail(p.position, p.yaw, p.speedMs, p.perfectNitroActive);
    }
    if (rc.envLighting?.isRain) {
      rc.effects.updateRain(dt, p.position, p.yaw, p.speedMs);
      rc.effects.emitRainSpray(p.position, p.yaw, p.speedMs);
    }

    rc.trafficAndRivals.update(dt, p, true, rc.cfg.laps, rc.elapsedSec, this.sound, rc.effects);
    rc.effects.update(dt);
    this.cameraRig.updateRaceCamera(p, dt);

    // Sound telemetry
    this.sound.updateTelemetry(
      p.rpmNorm,
      ctrl.throttle,
      p.isDrifting ? Math.min(1, p.driftAngleDeg / 38) : 0,
      p.nitroActive,
      p.nitroIntensity
    );

    // Update HUD
    document.getElementById('hud-speed').textContent = p.speedKmh;
    document.getElementById('hud-gear').textContent = p.gear;
    document.getElementById('hud-rpm-fill').style.width = `${Math.min(100, p.rpmNorm * 100).toFixed(0)}%`;
    const nitroFill = document.getElementById('hud-nitro-fill');
    nitroFill.style.width = `${(p.nitro * 100).toFixed(1)}%`;
    nitroFill.classList.toggle('boosting', p.nitroActive);
    nitroFill.classList.toggle('perfect', p.nitroActive && p.perfectNitroActive);
    document.querySelector('.telemetry-cluster')?.classList.toggle('boosting', p.nitroActive);
    document.getElementById('ctrl-nitro')?.classList.toggle('boosting', p.nitroActive);
    document.getElementById('hud-perfect-nitro').classList.toggle('hidden', !(p.nitro >= 0.55 && p.nitro <= 0.77));
    document.getElementById('speed-lines').classList.toggle('hidden', !(p.nitroActive || p.speedKmh > 245));
    if (!p.nitroActive && p.nitroIntensity < 0.08) {
      document.getElementById('nitro-pulse-edge')?.classList.add('hidden');
    }

    const totalDriftLive = Math.round(p.totalDriftPts + p.currentDriftPts);
    document.getElementById('hud-total-drift').textContent = totalDriftLive;
    document.getElementById('hud-total-stunt').textContent = Math.round(p.totalStuntPts);
    document.getElementById('hud-fps-badge').textContent = `${this.graphics.currentFps} FPS • ${this.graphics.activeTier.toUpperCase()}`;

    const driftBanner = document.getElementById('hud-drift-banner');
    if (p.currentDriftPts > 15) {
      driftBanner.classList.remove('hidden');
      document.getElementById('hud-drift-pts').textContent = Math.round(p.currentDriftPts);
      document.getElementById('hud-drift-combo').textContent = `x${p.driftCombo.toFixed(1)}`;
      document.getElementById('hud-drift-angle').textContent = `${p.driftAngleDeg}°`;
    } else {
      driftBanner.classList.add('hidden');
    }

    if (rc.stuntBannerTimer > 0) {
      rc.stuntBannerTimer -= dt;
      if (rc.stuntBannerTimer <= 0) {
        document.getElementById('hud-stunt-banner').classList.add('hidden');
      }
    }

    document.getElementById('hud-wrongway').classList.toggle('hidden', !p.wrongWay);
    document.getElementById('stuck-prompt').classList.toggle('hidden', !p.isStuckPrompt);

    if (rc.cfg.rivalsCount > 0) {
      const rank = rc.trafficAndRivals.getPlayerRank(p.totalProgress);
      document.getElementById('hud-pos').textContent = `${rank}/${rc.cfg.rivalsCount + 1}`;
    }

    if (rc.cfg.mode === 'drift' || rc.cfg.mode === 'stunt') {
      const rem = Math.max(0, rc.cfg.timeLimitSec - rc.elapsedSec);
      document.getElementById('hud-timer-label').textContent = 'LEFT';
      document.getElementById('hud-timer').textContent = formatTime(rem);
      if (rem <= 0) this.finishRace();
    } else {
      document.getElementById('hud-timer-label').textContent = 'TIME';
      document.getElementById('hud-timer').textContent = formatTime(rc.elapsedSec);
      document.getElementById('hud-lap').textContent = `${Math.min(p.lap, rc.cfg.laps)}/${rc.cfg.laps}`;
      if (rc.cfg.mode !== 'free_drive' && p.lap > rc.cfg.laps) {
        this.finishRace();
      }
    }
  }

  openSettingsModal() {
    this.sound.playUi('click');
    const modal = document.getElementById('info-modal');
    document.getElementById('info-modal-title').textContent = 'SETTINGS';
    const s = this.save.data.settings;
    document.getElementById('info-modal-body').innerHTML = `
      <div class="setting-row">
        <span>Graphics Quality</span>
        <div class="option-chips">
          ${['auto', 'low', 'medium', 'high', 'ultra'].map((q) =>
            `<button class="opt-chip ${s.graphics === q ? 'active' : ''}" data-gfx="${q}">${q.toUpperCase()}</button>`
          ).join('')}
        </div>
      </div>
      <div class="setting-row">
        <span>Music Volume</span>
        <input id="set-music" type="range" min="0" max="1" step="0.05" value="${s.musicVol}" />
      </div>
      <div class="setting-row">
        <span>Engine Volume</span>
        <input id="set-engine" type="range" min="0" max="1" step="0.05" value="${s.engineVol}" />
      </div>
      <div class="setting-row">
        <span>SFX Volume</span>
        <input id="set-sfx" type="range" min="0" max="1" step="0.05" value="${s.sfxVol}" />
      </div>
      <div class="setting-row">
        <span>Steering Sensitivity</span>
        <input id="set-steer" type="range" min="0.7" max="1.35" step="0.05" value="${s.steerSensitivity}" />
      </div>
      <div class="setting-row">
        <span>Privacy Policy</span>
        <button id="btn-view-privacy" class="btn-secondary">VIEW POLICY</button>
      </div>
      <div class="setting-row">
        <span>Local Save Data</span>
        <button id="btn-reset-save" class="btn-danger">RESET PROGRESS</button>
      </div>
    `;
    modal.classList.remove('hidden');

    const body = document.getElementById('info-modal-body');
    body.querySelectorAll('[data-gfx]').forEach((b) => {
      b.addEventListener('click', () => {
        s.graphics = b.dataset.gfx;
        this.graphics.setQualityMode(s.graphics);
        this.save.save();
        if (this.screenState === 'menu') {
          this.enterMenuShowroom();
        } else if (this.screenState === 'garage') {
          this.clearScene();
          const { group } = buildShowroomScene(this.scene, this.envTexture, this.graphics.getProfile());
          this.showroomGroup = group;
          this.showcaseCar = null;
          this.rebuildGarageCarMesh();
        }
        this.openSettingsModal();
      });
    });
    body.querySelector('#set-music').addEventListener('input', (e) => {
      s.musicVol = parseFloat(e.target.value);
      this.sound.setVolumes({ music: s.musicVol });
      this.save.save();
    });
    body.querySelector('#set-engine').addEventListener('input', (e) => {
      s.engineVol = parseFloat(e.target.value);
      this.sound.setVolumes({ engine: s.engineVol });
      this.save.save();
    });
    body.querySelector('#set-sfx').addEventListener('input', (e) => {
      s.sfxVol = parseFloat(e.target.value);
      this.sound.setVolumes({ sfx: s.sfxVol });
      this.save.save();
    });
    body.querySelector('#set-steer').addEventListener('input', (e) => {
      s.steerSensitivity = parseFloat(e.target.value);
      this.input.sensitivity = s.steerSensitivity;
      this.save.save();
    });
    body.querySelector('#btn-view-privacy').addEventListener('click', () => {
      this.openPrivacyPolicyModal();
    });
    body.querySelector('#btn-reset-save').addEventListener('click', () => {
      this.save.resetAll();
      modal.classList.add('hidden');
      this.enterMenuShowroom();
    });
  }

  async openPrivacyPolicyModal() {
    this.sound.playUi('click');
    const modal = document.getElementById('info-modal');
    const title = document.getElementById('info-modal-title');
    const body = document.getElementById('info-modal-body');
    title.textContent = 'PRIVACY POLICY';
    body.innerHTML = `
      <div class="privacy-viewer">
        <p class="privacy-loading">Loading offline Privacy Policy...</p>
      </div>
      <div class="privacy-actions">
        <button id="btn-privacy-back" class="btn-secondary">← BACK TO SETTINGS</button>
      </div>
    `;
    modal.classList.remove('hidden');

    body.querySelector('#btn-privacy-back')?.addEventListener('click', () => {
      this.openSettingsModal();
    });

    try {
      const resp = await fetch('privacy-policy.html');
      if (!resp.ok) throw new Error('Policy asset unavailable');
      const html = await resp.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const mainNode = doc.getElementById('privacy-policy-content') || doc.body;
      const viewer = body.querySelector('.privacy-viewer');
      if (viewer && mainNode) {
        viewer.innerHTML = mainNode.innerHTML;
      }
    } catch (_err) {
      const viewer = body.querySelector('.privacy-viewer');
      if (viewer) {
        viewer.innerHTML = `
          <p><strong>NEON LEGENDS 3D</strong> stores gameplay progress and audio/graphics settings locally on your device.</p>
          <p>Advertising is disabled in this release (ADS_ENABLED = false) and no ad SDK collects or transmits data.</p>
        `;
      }
    }
  }

  openProfileModal() {
    this.sound.playUi('click');
    const modal = document.getElementById('info-modal');
    document.getElementById('info-modal-title').textContent = 'DRIVER PROFILE';
    const st = this.save.data.stats;
    const ownedCount = Object.values(this.save.data.unlockedCars).filter(Boolean).length;
    const missionsDone = Object.values(this.save.data.completedMissions).filter((m) => m.completed).length;

    document.getElementById('info-modal-body').innerHTML = `
      <div class="res-line"><span>Driver Level</span><strong>LVL ${this.save.data.level} (${this.save.data.xp} XP)</strong></div>
      <div class="res-line"><span>Credits Balance</span><strong style="color:#ffd166">${this.save.data.coins.toLocaleString()} CR</strong></div>
      <div class="res-line"><span>Garage Collection</span><strong>${ownedCount} / ${CARS.length} Vehicles</strong></div>
      <div class="res-line"><span>Career Progress</span><strong>${missionsDone} / ${CAREER_MISSIONS.length} Events</strong></div>
      <div class="res-line"><span>Events Completed / Wins</span><strong>${st.racesCompleted} / ${st.wins}</strong></div>
      <div class="res-line"><span>Lifetime Drift Points</span><strong>${st.totalDriftPts.toLocaleString()}</strong></div>
      <div class="res-line"><span>Longest Jump</span><strong>${st.longestJumpM} M</strong></div>
    `;
    modal.classList.remove('hidden');
  }

  openDailyModal() {
    this.sound.playUi('click');
    const res = this.save.claimDailyReward();
    const modal = document.getElementById('info-modal');
    document.getElementById('info-modal-title').textContent = 'DAILY SUPPLY DROP';
    document.getElementById('info-modal-body').innerHTML = res.ok
      ? `<p>Daily Motorsport Bonus Claimed!</p><h3 style="color:#ffd166">+${res.coins.toLocaleString()} CR &amp; +120 XP</h3>`
      : `<p>You have already claimed today's supply drop. Return tomorrow for your next bonus!</p>`;
    modal.classList.remove('hidden');
    this.refreshMenuUI();
  }

  bindUI() {
    // Main menu buttons
    document.getElementById('btn-open-garage').addEventListener('click', () => this.enterGarage());
    document.getElementById('btn-quick-race').addEventListener('click', () => this.openModeSetup('race'));
    document.getElementById('btn-mode-career').addEventListener('click', () => this.openModeSetup('career'));
    document.getElementById('btn-mode-freedrive').addEventListener('click', () => this.openModeSetup('free_drive'));
    document.getElementById('btn-mode-timetrial').addEventListener('click', () => this.openModeSetup('time_trial'));
    document.getElementById('btn-mode-drift').addEventListener('click', () => this.openModeSetup('drift'));
    document.getElementById('btn-mode-stunt').addEventListener('click', () => this.openModeSetup('stunt'));
    document.getElementById('btn-settings').addEventListener('click', () => this.openSettingsModal());
    document.getElementById('btn-profile').addEventListener('click', () => this.openProfileModal());
    document.getElementById('btn-daily-reward').addEventListener('click', () => this.openDailyModal());

    // Setup & Info modals
    document.getElementById('btn-close-setup').addEventListener('click', () => {
      document.getElementById('setup-modal').classList.add('hidden');
    });
    document.getElementById('btn-launch-event').addEventListener('click', () => this.startEventFromSetup());
    document.getElementById('btn-close-info').addEventListener('click', () => {
      document.getElementById('info-modal').classList.add('hidden');
    });

    // Garage actions & touch orbit + pinch zoom
    document.getElementById('btn-garage-back').addEventListener('click', () => this.enterMenuShowroom());
    document.getElementById('btn-garage-action').addEventListener('click', () => {
      const car = getCarById(this.garageSelectedCarId);
      if (this.save.isCarUnlocked(car.id)) {
        this.save.selectCar(car.id);
      } else {
        this.save.purchaseCar(car);
      }
      this.sound.playUi('start');
      this.renderGarageUI();
      this.refreshMenuUI();
    });
    document.getElementById('btn-garage-race').addEventListener('click', () => {
      if (this.save.isCarUnlocked(this.garageSelectedCarId)) {
        this.save.selectCar(this.garageSelectedCarId);
        this.openModeSetup('race');
      }
    });

    document.querySelectorAll('.gtab').forEach((tab) => {
      tab.addEventListener('click', () => {
        this.garageTab = tab.dataset.tab;
        document.querySelectorAll('.gtab').forEach((t) => t.classList.toggle('active', t === tab));
        this.renderGarageUI();
      });
    });

    document.querySelectorAll('.cam-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.cam-preset').forEach((b) => b.classList.toggle('active', b === btn));
        this.cameraRig.setGaragePreset(btn.dataset.cam);
      });
    });

    document.getElementById('btn-cam-reset').addEventListener('click', () => {
      this.sound.playUi('click');
      document.querySelectorAll('.cam-preset').forEach((b) => b.classList.toggle('active', b.dataset.cam === 'threeQuarter'));
      this.cameraRig.setGaragePreset('threeQuarter');
    });

    const togglePanelBtn = document.getElementById('btn-toggle-garage-panel');
    const leftPanel = document.getElementById('garage-left-panel');
    togglePanelBtn.addEventListener('click', () => {
      const collapsed = leftPanel.classList.toggle('collapsed');
      togglePanelBtn.textContent = collapsed ? 'SHOW UI' : 'HIDE UI';
    });

    const doorsBtn = document.getElementById('btn-anim-doors');
    doorsBtn.addEventListener('click', () => {
      if (!this.showcaseCar || typeof this.showcaseCar.setDoorsOpen !== 'function') return;
      this.sound.playUi('click');
      const open = doorsBtn.classList.toggle('active');
      this.showcaseCar.setDoorsOpen(open);
    });

    const lightsBtn = document.getElementById('btn-anim-lights');
    lightsBtn.addEventListener('click', () => {
      if (!this.showcaseCar || typeof this.showcaseCar.setLightsEnabled !== 'function') return;
      this.sound.playUi('click');
      const on = lightsBtn.classList.toggle('active');
      this.showcaseCar.setLightsEnabled(on);
    });

    const wheelsBtn = document.getElementById('btn-anim-wheels');
    wheelsBtn.addEventListener('click', () => {
      this.sound.playUi('click');
      const spin = wheelsBtn.classList.toggle('active');
      this.garageWheelSpin = spin;
      if (this.showcaseCar && typeof this.showcaseCar.setShowroomWheelSpin === 'function') {
        this.showcaseCar.setShowroomWheelSpin(spin);
      }
    });

    // Garage touch drag (with smooth momentum) & pinch-to-zoom
    const touchZone = document.getElementById('garage-touch-zone');
    const pointers = new Map();
    let prevPinchDist = null;
    touchZone.addEventListener('pointerdown', (e) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchZone.setPointerCapture) {
        try { touchZone.setPointerCapture(e.pointerId); } catch (_) {}
      }
    });
    touchZone.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      const prev = pointers.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.size === 1) {
        this.cameraRig.applyOrbitDrag(dx, dy);
      } else if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (prevPinchDist !== null) {
          this.cameraRig.applyZoomDelta(-(dist - prevPinchDist) * 0.022);
        }
        prevPinchDist = dist;
      }
    });
    const endOrbit = (e) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) prevPinchDist = null;
      if (pointers.size === 0) this.cameraRig.endOrbitDrag();
    };
    touchZone.addEventListener('pointerup', endOrbit);
    touchZone.addEventListener('pointercancel', endOrbit);
    touchZone.addEventListener('lostpointercapture', endOrbit);
    touchZone.addEventListener('wheel', (e) => {
      this.cameraRig.applyZoomDelta(e.deltaY * 0.004);
    }, { passive: true });

    // Gameplay HUD buttons
    document.getElementById('btn-hud-pause').addEventListener('click', () => this.pauseRace());
    document.getElementById('btn-hud-camera').addEventListener('click', () => {
      const name = this.cameraRig.cycleMode();
      document.getElementById('btn-hud-camera').textContent = `CAM: ${name.toUpperCase()}`;
    });
    document.getElementById('btn-hud-reset').addEventListener('click', () => {
      if (this.raceContext) this.raceContext.physics.resetToNearestValidRoad();
    });
    document.getElementById('btn-stuck-reset').addEventListener('click', () => {
      if (this.raceContext) this.raceContext.physics.resetToNearestValidRoad();
    });

    // Pause Modal
    document.getElementById('btn-pause-resume').addEventListener('click', () => this.resumeRace());
    document.getElementById('btn-pause-restart').addEventListener('click', () => {
      if (this.raceContext) this.startRace(this.raceContext.cfg);
    });
    document.getElementById('btn-pause-camera').addEventListener('click', () => {
      const name = this.cameraRig.cycleMode();
      document.getElementById('btn-hud-camera').textContent = `CAM: ${name.toUpperCase()}`;
    });
    document.getElementById('btn-pause-settings').addEventListener('click', () => this.openSettingsModal());
    document.getElementById('btn-pause-quit').addEventListener('click', () => {
      document.getElementById('pause-modal').classList.add('hidden');
      this.enterMenuShowroom();
    });

    // Results Modal
    document.getElementById('btn-results-restart').addEventListener('click', () => {
      if (this.raceContext) this.startRace(this.raceContext.cfg);
    });
    document.getElementById('btn-results-menu').addEventListener('click', () => {
      document.getElementById('results-modal').classList.add('hidden');
      this.enterMenuShowroom();
    });

    // Error & Exit Modals
    document.getElementById('btn-retry-init').addEventListener('click', () => this.initEngine());
    document.getElementById('btn-safe-mode').addEventListener('click', () => {
      this.save.data.settings.graphics = 'low';
      this.save.save();
      this.initEngine();
    });
    document.getElementById('btn-exit-cancel').addEventListener('click', () => {
      document.getElementById('exit-modal').classList.add('hidden');
    });
    document.getElementById('btn-exit-confirm').addEventListener('click', () => {
      if (window.NeonBridge && typeof window.NeonBridge.exitApp === 'function') {
        window.NeonBridge.exitApp();
      }
    });
  }

  onAppPause() {
    this.input.clearAll();
    this.sound.onAppPause();
    if (this.screenState === 'racing' && !this.paused && this.raceContext && !this.raceContext.finished) {
      this.pauseRace();
    }
  }

  onAppResume() {
    this.sound.onAppResume();
  }

  handleBack() {
    const openModalIds = ['info-modal', 'setup-modal', 'results-modal', 'exit-modal'];
    for (const id of openModalIds) {
      const el = document.getElementById(id);
      if (el && !el.classList.contains('hidden')) {
        el.classList.add('hidden');
        return 'HANDLED';
      }
    }

    if (this.screenState === 'racing') {
      if (!this.paused) {
        this.pauseRace();
      } else {
        this.resumeRace();
      }
      return 'HANDLED';
    }

    if (this.screenState === 'garage') {
      this.enterMenuShowroom();
      return 'HANDLED';
    }

    document.getElementById('exit-modal').classList.remove('hidden');
    return 'HANDLED';
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new NeonLegendsApp();
});
