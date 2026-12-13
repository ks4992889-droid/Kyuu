export class InputManager {
  constructor() {
    this.activePointers = new Map(); // pointerId -> action
    this.actions = {
      left: false,
      right: false,
      gas: false,
      brake: false,
      nitro: false,
      handbrake: false
    };
    this.keys = new Set();
    this.sensitivity = 1.0;
    this.steerSmoothed = 0;

    this.bindTouchButton('ctrl-left', 'left');
    this.bindTouchButton('ctrl-right', 'right');
    this.bindTouchButton('ctrl-gas', 'gas');
    this.bindTouchButton('ctrl-brake', 'brake');
    this.bindTouchButton('ctrl-nitro', 'nitro');
    this.bindTouchButton('ctrl-handbrake', 'handbrake');

    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => this.clearAll());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.clearAll();
    });
  }

  bindTouchButton(elementId, actionName) {
    const el = document.getElementById(elementId);
    if (!el) return;

    const releasePointer = (pointerId) => {
      if (this.activePointers.get(pointerId) === actionName) {
        this.activePointers.delete(pointerId);
      }
      this.recomputeTouchActions();
    };

    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (el.setPointerCapture) {
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
      }
      this.activePointers.set(e.pointerId, actionName);
      this.recomputeTouchActions();
    });

    el.addEventListener('pointerup', (e) => {
      e.preventDefault();
      releasePointer(e.pointerId);
    });

    el.addEventListener('pointercancel', (e) => {
      releasePointer(e.pointerId);
    });

    el.addEventListener('lostpointercapture', (e) => {
      releasePointer(e.pointerId);
    });
  }

  recomputeTouchActions() {
    for (const key of Object.keys(this.actions)) {
      this.actions[key] = false;
    }
    for (const act of this.activePointers.values()) {
      this.actions[act] = true;
    }

    const mapIds = {
      left: 'ctrl-left',
      right: 'ctrl-right',
      gas: 'ctrl-gas',
      brake: 'ctrl-brake',
      nitro: 'ctrl-nitro',
      handbrake: 'ctrl-handbrake'
    };
    for (const [act, id] of Object.entries(mapIds)) {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('pressed', this.actions[act]);
    }
  }

  clearAll() {
    this.activePointers.clear();
    this.keys.clear();
    this.steerSmoothed = 0;
    this.recomputeTouchActions();
  }

  getControls(dt) {
    const kLeft = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    const kRight = this.keys.has('ArrowRight') || this.keys.has('KeyD');
    const kGas = this.keys.has('ArrowUp') || this.keys.has('KeyW');
    const kBrake = this.keys.has('ArrowDown') || this.keys.has('KeyS');
    const kNitro = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyN');
    const kHandbrake = this.keys.has('Space');

    const rawSteer =
      ((this.actions.left || kLeft) ? 1 : 0) -
      ((this.actions.right || kRight) ? 1 : 0);

    const targetSteer = rawSteer * Math.max(0.7, Math.min(1.35, this.sensitivity));
    const rate = rawSteer !== 0 ? 11.5 : 14.0;
    this.steerSmoothed += (targetSteer - this.steerSmoothed) * Math.min(1, dt * rate);

    return {
      steer: this.steerSmoothed,
      throttle: (this.actions.gas || kGas) ? 1 : 0,
      brake: (this.actions.brake || kBrake) ? 1 : 0,
      nitro: this.actions.nitro || kNitro,
      handbrake: this.actions.handbrake || kHandbrake
    };
  }
}
