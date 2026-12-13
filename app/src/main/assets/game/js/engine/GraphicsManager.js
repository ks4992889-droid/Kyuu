import * as THREE from '../../vendor/three.module.min.js';

export const GRAPHICS_PROFILES = {
  low: {
    label: 'LOW',
    pixelRatioCap: 0.75,
    shadows: false,
    shadowMapSize: 512,
    particleScale: 0.45,
    envDetail: 0.55,
    toneMappingExposure: 1.08
  },
  medium: {
    label: 'MEDIUM',
    pixelRatioCap: 1.0,
    shadows: true,
    shadowMapSize: 1024,
    particleScale: 0.75,
    envDetail: 0.8,
    toneMappingExposure: 1.15
  },
  high: {
    label: 'HIGH',
    pixelRatioCap: 1.45,
    shadows: true,
    shadowMapSize: 1536,
    particleScale: 1.0,
    envDetail: 1.0,
    toneMappingExposure: 1.2
  },
  ultra: {
    label: 'ULTRA',
    pixelRatioCap: 2.0,
    shadows: true,
    shadowMapSize: 2048,
    particleScale: 1.35,
    envDetail: 1.0,
    toneMappingExposure: 1.25
  }
};

export class GraphicsManager {
  constructor(canvas, onFatalError, onContextRestored) {
    this.canvas = canvas;
    this.onFatalError = onFatalError;
    this.onContextRestored = onContextRestored;
    this.renderer = null;
    this.mode = 'auto';
    this.activeTier = 'high';
    this.fpsHistory = [];
    this.currentFps = 60;
    this.contextLost = false;
    this.autoAdjustCooldown = 0;

    this.initRenderer();
  }

  initRenderer() {
    const testGl = this.canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' })
      || this.canvas.getContext('webgl', { antialias: true })
      || this.canvas.getContext('experimental-webgl');

    if (!testGl) {
      throw new Error('WebGL hardware graphics are unavailable on this device.');
    }

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      context: testGl,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true
    });

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      if (this.onFatalError) {
        this.onFatalError('WebGL graphics context was interrupted. Attempting recovery...');
      }
    }, false);

    this.canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.applyProfile(this.activeTier);
      if (this.onContextRestored) this.onContextRestored();
    }, false);

    this.setQualityMode('auto');
  }

  setQualityMode(mode) {
    this.mode = GRAPHICS_PROFILES[mode] || mode === 'auto' ? mode : 'auto';
    if (this.mode === 'auto') {
      const dpr = window.devicePixelRatio || 1;
      this.applyProfile(dpr >= 2 ? 'high' : 'medium');
    } else {
      this.applyProfile(this.mode);
    }
  }

  applyProfile(tier) {
    this.activeTier = GRAPHICS_PROFILES[tier] ? tier : 'medium';
    const profile = GRAPHICS_PROFILES[this.activeTier];
    if (!this.renderer) return;

    const dpr = Math.min(window.devicePixelRatio || 1, profile.pixelRatioCap);
    this.renderer.setPixelRatio(Math.max(0.65, dpr));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = profile.shadows;
    this.renderer.toneMappingExposure = profile.toneMappingExposure;
  }

  getProfile() {
    return GRAPHICS_PROFILES[this.activeTier] || GRAPHICS_PROFILES.medium;
  }

  applyEnvironmentExposure(envLighting = null) {
    if (!this.renderer) return;
    const base = this.getProfile().toneMappingExposure;
    if (!envLighting) {
      this.renderer.toneMappingExposure = base;
      return;
    }
    const timeMult =
      envLighting.effectiveTime === 'day' ? 0.94 :
      envLighting.effectiveTime === 'sunset' ? 1.02 : 1.08;
    const weatherMult = envLighting.isRain ? 0.98 : 1.0;
    this.renderer.toneMappingExposure = Number((base * timeMult * weatherMult).toFixed(3));
  }

  handleResize(camera) {
    if (!this.renderer) return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    if (camera) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    const profile = this.getProfile();
    const dpr = Math.min(window.devicePixelRatio || 1, profile.pixelRatioCap);
    this.renderer.setPixelRatio(Math.max(0.65, dpr));
    this.renderer.setSize(w, h, false);
  }

  recordFrame(dtSec) {
    if (dtSec <= 0 || dtSec > 0.5) return;
    const fps = 1 / dtSec;
    this.fpsHistory.push(fps);
    if (this.fpsHistory.length > 45) this.fpsHistory.shift();
    const sum = this.fpsHistory.reduce((a, b) => a + b, 0);
    this.currentFps = Math.round(sum / this.fpsHistory.length);

    if (this.mode === 'auto') {
      this.autoAdjustCooldown -= dtSec;
      if (this.autoAdjustCooldown <= 0 && this.fpsHistory.length >= 30) {
        if (this.currentFps < 28 && this.activeTier !== 'low') {
          const next = this.activeTier === 'ultra' ? 'high' : this.activeTier === 'high' ? 'medium' : 'low';
          this.applyProfile(next);
          this.autoAdjustCooldown = 4.0;
        } else if (this.currentFps > 56 && this.activeTier === 'low') {
          this.applyProfile('medium');
          this.autoAdjustCooldown = 6.0;
        }
      }
    }
  }

  disposeSceneObjects(root) {
    if (!root) return;
    root.traverse((obj) => {
      if (obj.geometry && typeof obj.geometry.dispose === 'function') {
        obj.geometry.dispose();
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'bumpMap']) {
            if (m[key] && !m[key].userData?.shared && typeof m[key].dispose === 'function') {
              m[key].dispose();
            }
          }
          if (typeof m.dispose === 'function') m.dispose();
        }
      }
    });
  }
}
