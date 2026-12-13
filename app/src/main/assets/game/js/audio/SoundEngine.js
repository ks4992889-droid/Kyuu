export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.engineGain = null;
    this.sfxGain = null;

    this.volumes = { music: 0.55, engine: 0.78, sfx: 0.85 };
    this.initialized = false;
    this.mutedByLifecycle = false;

    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.engineVoiceGain = null;
    this.engineProfile = { baseHz: 56, maxHz: 245, wave: 'sawtooth', harmonic: 1.5, turbo: 1.0 };

    this.driftGain = null;
    this.driftFilter = null;
    this.nitroGain = null;
    this.nitroFilter = null;
    this.nitroWhineOsc = null;
    this.nitroWhineGain = null;
    this.musicTimer = null;
    this.musicStep = 0;
    this.isRacing = false;
  }

  unlock() {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.engineGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();

        this.musicGain.connect(this.masterGain);
        this.engineGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        this.applyVolumes();
        this.setupContinuousNodes();
        this.startMusicLoop();
        this.initialized = true;
      }
      if (this.ctx.state === 'suspended' && !this.mutedByLifecycle) {
        this.ctx.resume().catch(() => {});
      }
    } catch (_e) {
      // Audio unavailable in headless environment
    }
  }

  setVolumes(vols) {
    this.volumes = { ...this.volumes, ...vols };
    this.applyVolumes();
  }

  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicGain.gain.setTargetAtTime(this.volumes.music * 0.28, t, 0.05);
    this.engineGain.gain.setTargetAtTime(this.isRacing ? this.volumes.engine * 0.42 : 0.0, t, 0.06);
    this.sfxGain.gain.setTargetAtTime(this.volumes.sfx * 0.55, t, 0.04);
  }

  setupContinuousNodes() {
    // Engine dual-oscillator synth
    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineVoiceGain = this.ctx.createGain();

    this.engineOsc1.type = 'sawtooth';
    this.engineOsc2.type = 'triangle';
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 380;
    this.engineFilter.Q.value = 3.2;
    this.engineVoiceGain.gain.value = 0.0;

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineVoiceGain);
    this.engineVoiceGain.connect(this.engineGain);

    this.engineOsc1.start();
    this.engineOsc2.start();

    // Shared noise buffer for tyre screech and nitro jet
    const bufLen = this.ctx.sampleRate * 2;
    const noiseBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const driftSrc = this.ctx.createBufferSource();
    driftSrc.buffer = noiseBuf;
    driftSrc.loop = true;
    this.driftFilter = this.ctx.createBiquadFilter();
    this.driftFilter.type = 'bandpass';
    this.driftFilter.frequency.value = 1350;
    this.driftFilter.Q.value = 5.5;
    this.driftGain = this.ctx.createGain();
    this.driftGain.gain.value = 0;
    driftSrc.connect(this.driftFilter);
    this.driftFilter.connect(this.driftGain);
    this.driftGain.connect(this.sfxGain);
    driftSrc.start();

    const nitroSrc = this.ctx.createBufferSource();
    nitroSrc.buffer = noiseBuf;
    nitroSrc.loop = true;
    this.nitroFilter = this.ctx.createBiquadFilter();
    this.nitroFilter.type = 'bandpass';
    this.nitroFilter.frequency.value = 680;
    this.nitroFilter.Q.value = 1.15;
    this.nitroGain = this.ctx.createGain();
    this.nitroGain.gain.value = 0;
    nitroSrc.connect(this.nitroFilter);
    this.nitroFilter.connect(this.nitroGain);
    this.nitroGain.connect(this.sfxGain);
    nitroSrc.start();

    // High-tech jet turbine harmonic whine layered onto nitro surge
    this.nitroWhineOsc = this.ctx.createOscillator();
    this.nitroWhineOsc.type = 'sawtooth';
    this.nitroWhineOsc.frequency.value = 320;
    const whineFilter = this.ctx.createBiquadFilter();
    whineFilter.type = 'bandpass';
    whineFilter.frequency.value = 950;
    whineFilter.Q.value = 2.4;
    this.nitroWhineGain = this.ctx.createGain();
    this.nitroWhineGain.gain.value = 0;
    this.nitroWhineOsc.connect(whineFilter);
    whineFilter.connect(this.nitroWhineGain);
    this.nitroWhineGain.connect(this.sfxGain);
    this.nitroWhineOsc.start();
  }

  setEngineProfile(profile) {
    if (!profile) return;
    this.engineProfile = profile;
    if (this.engineOsc1) {
      this.engineOsc1.type = profile.wave || 'sawtooth';
    }
  }

  setRacingActive(active) {
    this.isRacing = active;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(active ? this.volumes.engine * 0.42 : 0.0, t, 0.06);
    if (!active) {
      this.driftGain?.gain.setTargetAtTime(0, t, 0.04);
      this.nitroGain?.gain.setTargetAtTime(0, t, 0.04);
      this.nitroWhineGain?.gain.setTargetAtTime(0, t, 0.04);
    }
  }

  updateTelemetry(rpmNorm, throttle, driftIntensity, nitroActive, nitroIntensity = 0) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.isRacing) return;
    const t = this.ctx.currentTime;
    const p = this.engineProfile;
    const freq = p.baseHz + (p.maxHz - p.baseHz) * Math.max(0.05, Math.min(1.18, rpmNorm));
    const nLevel = nitroActive ? Math.max(0.7, nitroIntensity) : Math.max(0, nitroIntensity * 0.5);

    this.engineOsc1.frequency.setTargetAtTime(freq, t, 0.03);
    this.engineOsc2.frequency.setTargetAtTime(freq * p.harmonic, t, 0.03);
    this.engineFilter.frequency.setTargetAtTime(280 + rpmNorm * 1450 + nLevel * 650, t, 0.04);
    this.engineVoiceGain.gain.setTargetAtTime(0.28 + throttle * 0.42 + nLevel * 0.22, t, 0.04);

    this.driftGain.gain.setTargetAtTime(Math.min(0.45, driftIntensity * 0.45), t, 0.05);
    this.driftFilter.frequency.setTargetAtTime(1150 + driftIntensity * 520, t, 0.05);
    this.nitroGain.gain.setTargetAtTime(nitroActive ? 0.48 : nLevel * 0.18, t, 0.05);
    this.nitroFilter?.frequency.setTargetAtTime(620 + rpmNorm * 680 + nLevel * 320, t, 0.05);
    this.nitroWhineOsc?.frequency.setTargetAtTime(290 + rpmNorm * 240 + nLevel * 120, t, 0.05);
    this.nitroWhineGain?.gain.setTargetAtTime(nitroActive ? 0.11 : 0.0, t, 0.05);
  }

  playNitroIgnite(isPerfect = false) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    // Punchy low-end pressure thump
    const bass = this.ctx.createOscillator();
    const bg = this.ctx.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(isPerfect ? 145 : 120, t);
    bass.frequency.exponentialRampToValueAtTime(38, t + 0.24);
    bg.gain.setValueAtTime(0.42, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    bass.connect(bg);
    bg.connect(this.sfxGain);
    bass.start(t);
    bass.stop(t + 0.28);

    // Upward turbine plasma whoosh sweep
    const sweep = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sweep.type = 'triangle';
    sweep.frequency.setValueAtTime(220, t);
    sweep.frequency.exponentialRampToValueAtTime(isPerfect ? 1120 : 860, t + 0.22);
    sg.gain.setValueAtTime(0.18, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    sweep.connect(sg);
    sg.connect(this.sfxGain);
    sweep.start(t);
    sweep.stop(t + 0.30);
  }

  playGearShift() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1900 * (this.engineProfile.turbo || 1), t);
    osc.frequency.exponentialRampToValueAtTime(750, t + 0.08);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.095);
  }

  playCollision(strength = 0.6) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.18);
    g.gain.setValueAtTime(Math.min(0.6, 0.2 + strength * 0.35), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.21);
  }

  playCountdown(isGo = false) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, t);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (isGo ? 0.38 : 0.18));
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + (isGo ? 0.4 : 0.2));
  }

  playFinishFanfare() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((hz, i) => {
      const t = this.ctx.currentTime + i * 0.09;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(hz, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  playUi(kind = 'click') {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(kind === 'start' ? 680 : 520, t);
    osc.frequency.exponentialRampToValueAtTime(kind === 'start' ? 1020 : 640, t + 0.07);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.09);
  }

  startMusicLoop() {
    if (this.musicTimer) return;
    // Original cyber-motorsport synth arpeggio + bass pulse (D minor pentatonic)
    const bassSeq = [73.42, 73.42, 87.31, 98.0, 65.41, 65.41, 82.41, 98.0];
    const leadSeq = [293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 392.0, 587.33];
    this.musicTimer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.mutedByLifecycle || this.volumes.music <= 0.01) {
        return;
      }
      const step = this.musicStep % 8;
      this.musicStep += 1;
      const t = this.ctx.currentTime;

      // Bass pulse
      const bass = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      bass.type = 'sawtooth';
      bass.frequency.setValueAtTime(bassSeq[step], t);
      bg.gain.setValueAtTime(0.16, t);
      bg.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
      const lf = this.ctx.createBiquadFilter();
      lf.type = 'lowpass';
      lf.frequency.value = 320;
      bass.connect(lf);
      lf.connect(bg);
      bg.connect(this.musicGain);
      bass.start(t);
      bass.stop(t + 0.2);

      // Lead synth arpeggio (elevated energy during racing)
      if (this.isRacing || step % 2 === 0) {
        const lead = this.ctx.createOscillator();
        const lg = this.ctx.createGain();
        lead.type = 'triangle';
        lead.frequency.setValueAtTime(leadSeq[step], t);
        lg.gain.setValueAtTime(this.isRacing ? 0.1 : 0.06, t);
        lg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        lead.connect(lg);
        lg.connect(this.musicGain);
        lead.start(t);
        lead.stop(t + 0.17);
      }
    }, 185);
  }

  onAppPause() {
    this.mutedByLifecycle = true;
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  onAppResume() {
    this.mutedByLifecycle = false;
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  dispose() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
