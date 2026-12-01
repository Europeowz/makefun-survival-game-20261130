export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this._unlocked = false;
  }

  unlock() {
    if (this._unlocked) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        if (this.ctx.state === 'suspended') {
          this.ctx.resume();
        }
      }
      this._unlocked = true;
    } catch (e) {
      console.warn('Web Audio init failed', e);
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _playTone(freq, duration, type = 'sine', gainVal = 0.1, freqEnd = null) {
    if (this.muted || !this.ctx) return;
    try {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (freqEnd !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(10, freqEnd), now + duration);
      }

      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + duration);
    } catch (e) {
      // Ignore audio execution errors
    }
  }

  chop() {
    this._playTone(120, 0.08, 'triangle', 0.2, 40);
  }

  pickup() {
    this._playTone(587.33, 0.1, 'sine', 0.1, 880);
  }

  craft() {
    this._playTone(440, 0.15, 'sine', 0.15, 659.25);
  }

  eat() {
    this._playTone(180, 0.12, 'sawtooth', 0.1, 260);
  }

  hurt() {
    this._playTone(100, 0.2, 'sawtooth', 0.25, 50);
  }

  growl() {
    this._playTone(75, 0.4, 'sawtooth', 0.2, 60);
  }

  bite() {
    this._playTone(300, 0.08, 'square', 0.15, 120);
  }

  cook() {
    this._playTone(523.25, 0.2, 'sine', 0.1, 783.99);
  }

  bird() {
    if (this.muted || !this.ctx) return;
    const startFreq = 1200 + Math.random() * 600;
    this._playTone(startFreq, 0.08, 'sine', 0.05, startFreq + 400);
  }

  startAmbience(daynight) {
    if (!this.ctx || this.muted) return;
    const isNight = daynight.isNight();
    if (!isNight) {
      if (Math.random() < 0.35) {
        this.bird();
      }
    } else {
      this._playTone(55, 0.8, 'sine', 0.08, 50);
    }
  }
}
