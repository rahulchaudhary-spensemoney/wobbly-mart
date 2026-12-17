// Cozy Cafe Procedural WebAudio Synthesizer & Upbeat Bossa/Marimba Groove
// Auto-mutes on user mute, Poki ad breaks, and tab blur.

class CafeAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.userMuted = false;
    this.adMuted = false;
    this.tabHidden = false;
    this.loopId = null;
    this.beat = 0;

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        this.tabHidden = document.hidden;
        this._syncGain();
      });
    }
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.isMuted() ? 0 : 0.65;
      this.master.connect(this.ctx.destination);
      this._startBossaGroove();
    }
    if (this.ctx && this.ctx.state === 'suspended' && !this.isMuted()) {
      this.ctx.resume().catch(() => {});
    }
    this._syncGain();
  }

  isMuted() {
    return this.userMuted || this.adMuted || this.tabHidden;
  }

  setUserMuted(m) {
    this.userMuted = Boolean(m);
    this._syncGain();
  }

  setAdMuted(m) {
    this.adMuted = Boolean(m);
    this._syncGain();
  }

  _syncGain() {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(this.isMuted() ? 0 : 0.65, now, 0.015);
  }

  _tone(f1, f2, dur, type = 'sine', vol = 0.22, delay = 0) {
    if (!this.ctx || this.isMuted()) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, f1), t0);
    if (f2 !== f1) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, f2), t0 + dur);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.012, dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _startBossaGroove() {
    if (this.loopId) return;
    const melody = [329.63, 392.0, 440.0, 523.25, 440.0, 392.0, 349.23, 392.0];
    const bass = [130.81, 130.81, 146.83, 196.0];
    this.loopId = setInterval(() => {
      if (!this.ctx || this.isMuted() || this.ctx.state !== 'running') return;
      const m = melody[this.beat % melody.length];
      this._tone(m, m * 0.997, 0.13, 'triangle', 0.04);
      if (this.beat % 2 === 0) {
        const b = bass[(this.beat / 2) % bass.length];
        this._tone(b, b * 0.98, 0.17, 'sine', 0.048);
      }
      this.beat++;
    }, 240);
  }

  pickupFood(stackCount) {
    const f = 320 + Math.min(10, stackCount) * 42;
    this._tone(f * 0.75, f * 1.25, 0.085, 'sine', 0.22);
  }

  serveFood(combo = 1) {
    const f = 520 + Math.min(8, combo) * 48;
    this._tone(f, f * 1.2, 0.09, 'triangle', 0.2);
  }

  orderDone(isVip = false) {
    if (isVip) {
      [523.25, 659.25, 783.99, 1046.5].forEach((n, i) =>
        this._tone(n, n * 1.01, 0.16, 'triangle', 0.24, i * 0.055)
      );
    } else {
      this._tone(587.33, 587.33, 0.08, 'triangle', 0.2);
      this._tone(880, 880, 0.16, 'sine', 0.24, 0.06);
    }
  }

  cashVacuum(combo = 0) {
    const f = 660 * Math.pow(1.045, Math.min(12, combo));
    this._tone(f, f * 1.15, 0.07, 'sine', 0.18);
  }

  padTick(ratio = 0) {
    const f = 340 + ratio * 420;
    this._tone(f, f * 1.05, 0.045, 'triangle', 0.14);
  }

  padUnlock() {
    [392.0, 493.88, 587.33, 783.99].forEach((n, i) => {
      this._tone(n, n * 1.01, 0.18, 'triangle', 0.26, i * 0.065);
      this._tone(n * 0.5, n * 0.5, 0.2, 'sine', 0.14, i * 0.065);
    });
  }

  dash() {
    this._tone(210, 560, 0.14, 'sine', 0.22);
    this._tone(330, 720, 0.11, 'triangle', 0.14, 0.02);
  }

  banditAlert() {
    this._tone(420, 310, 0.1, 'square', 0.12);
    this._tone(360, 260, 0.12, 'square', 0.12, 0.1);
  }

  banditBonk() {
    this._tone(180, 680, 0.14, 'sawtooth', 0.22);
    this._tone(520, 1040, 0.18, 'triangle', 0.24, 0.05);
  }

  trash() {
    this._tone(240, 110, 0.11, 'sine', 0.18);
  }

  portal() {
    this._tone(340, 920, 0.16, 'sine', 0.18);
  }

  stageComplete() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((n, i) => {
      this._tone(n, n * 1.01, 0.2, 'triangle', 0.26, i * 0.075);
    });
  }

  uiClick() {
    this._tone(540, 700, 0.05, 'sine', 0.15);
  }
}

export const sound = new CafeAudio();
