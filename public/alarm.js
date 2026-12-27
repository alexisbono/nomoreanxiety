// NoMoreAnxiety - Clean Classic "Beep-Beep-Beep" Alarm Engine
// Uses Web Audio API (zero external audio files needed):
//   - Crisp, clean repeating triple-beep (A5 / 880 Hz) with smooth fade-in/out
//   - Gentle vibration pulse where supported (Android; iOS Safari ignores vibrate)

class UglyAlarm {
  constructor() {
    this.ctx = null;
    this.burstTimer = null;
    this.vibrateTimer = null;
    this.ringing = false;
    this.unlocked = false;
  }

  ensureContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  playBeep(freq = 880, startOffset = 0, duration = 0.13, volume = 0.45) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + startOffset;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    // Soft sine wave so it's a clean "pee pee pee" with no harsh buzz
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.012);
    gain.gain.setValueAtTime(volume, t + Math.max(0.02, duration - 0.02));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  playTripleBeep() {
    // Classic repeating: beep - beep - beep
    this.playBeep(880, 0.0, 0.12, 0.5);
    this.playBeep(880, 0.21, 0.12, 0.5);
    this.playBeep(880, 0.42, 0.14, 0.55);
  }

  async unlock({ playChime = false } = {}) {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    try {
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      this.unlocked = ctx.state === "running";

      if (playChime && this.unlocked) {
        this.playBeep(784, 0, 0.09, 0.16);
        this.playBeep(988, 0.11, 0.12, 0.18);
      }
      return this.unlocked;
    } catch {
      return false;
    }
  }

  async start() {
    if (this.ringing) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        // iOS may require a user gesture before audio actually plays
      }
    }
    this.unlocked = ctx.state === "running";
    this.ringing = true;

    this.playTripleBeep();
    this.burstTimer = setInterval(() => {
      if (!this.ringing) return;
      this.playTripleBeep();
    }, 1250);

    if (navigator.vibrate) {
      navigator.vibrate([120, 90, 120, 90, 140]);
      this.vibrateTimer = setInterval(() => {
        navigator.vibrate([120, 90, 120, 90, 140]);
      }, 1250);
    }
  }

  stop() {
    this.ringing = false;
    if (this.burstTimer) {
      clearInterval(this.burstTimer);
      this.burstTimer = null;
    }
    if (this.vibrateTimer) {
      clearInterval(this.vibrateTimer);
      this.vibrateTimer = null;
    }
    if (navigator.vibrate) {
      try {
        navigator.vibrate(0);
      } catch {
        // ignore
      }
    }
  }

  isAudioBlocked() {
    return this.ringing && (!this.ctx || this.ctx.state !== "running");
  }
}

window.UglyAlarm = UglyAlarm;
