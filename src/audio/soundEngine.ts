export class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;
  public bgmEnabled = true;
  private bgmAudio: HTMLAudioElement | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private currentBgmMode: 'camp' | 'tower' = 'camp';

  private ensureCtx(): AudioContext | null {
    if (!this.enabled && !this.bgmEnabled) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public initExternalBgm(src = './assets/bgm.mp3'): void {
    const audio = new Audio();
    audio.src = src;
    audio.loop = true;
    audio.volume = 0.28;
    audio.addEventListener('canplaythrough', () => {
      this.bgmAudio = audio;
      if (this.bgmEnabled) {
        audio.play().catch(() => {});
      }
    });
    audio.addEventListener('error', () => {
      this.bgmAudio = null;
    });
  }

  public setBgmMode(mode: 'camp' | 'tower'): void {
    this.currentBgmMode = mode;
    this.syncBgmState();
  }

  public syncBgmState(): void {
    if (!this.bgmEnabled) {
      if (this.bgmAudio) this.bgmAudio.pause();
      if (this.bgmTimer !== null) {
        window.clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
      return;
    }

    if (this.bgmAudio) {
      this.bgmAudio.play().catch(() => {});
      return;
    }

    if (this.bgmTimer === null) {
      this.bgmTimer = window.setInterval(() => this.tickSynthBgm(), 420);
    }
  }

  private tickSynthBgm(): void {
    if (!this.bgmEnabled) return;
    const ctx = this.ensureCtx();
    if (!ctx || ctx.state !== 'running') return;

    const campScale = [220, 261.63, 329.63, 392.0, 440, 392.0, 329.63, 293.66];
    const towerScale = [146.83, 174.61, 220, 261.63, 293.66, 220, 196.0, 164.81];
    const notes = this.currentBgmMode === 'camp' ? campScale : towerScale;
    const freq = notes[this.bgmStep % notes.length];
    this.bgmStep++;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = this.currentBgmMode === 'camp' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.025, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.39);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public playSlash(tier: number): void {
    if (!this.enabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = tier >= 3 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(340 + tier * 55, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.13);

    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);

    if (tier >= 2) {
      const shimmer = ctx.createOscillator();
      const sGain = ctx.createGain();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(700 + tier * 140, now);
      shimmer.frequency.exponentialRampToValueAtTime(1300 + tier * 180, now + 0.16);
      sGain.gain.setValueAtTime(0.05, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      shimmer.connect(sGain);
      sGain.connect(ctx.destination);
      shimmer.start(now);
      shimmer.stop(now + 0.18);
    }
  }

  public playHit(isCrit: boolean, tier: number): void {
    if (!this.enabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isCrit ? 'square' : 'sine';
    osc.frequency.setValueAtTime(isCrit ? 250 + tier * 30 : 155, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.1);

    gain.gain.setValueAtTime(isCrit ? 0.13 : 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playDodge(isAuto: boolean): void {
    if (!this.enabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isAuto ? 540 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(isAuto ? 1150 : 900, now + 0.16);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playSkill(skillIdx: number): void {
    if (!this.enabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const baseNotes =
      skillIdx === 0
        ? [440, 660, 880]
        : skillIdx === 1
          ? [293, 587, 1174]
          : [330, 494, 659, 988];

    baseNotes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.21);
    });
  }

  public playEnhanceSuccess(tierUp: boolean): void {
    if (!this.enabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = tierUp
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
      : [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = tierUp ? 'triangle' : 'sine';
      const t = now + idx * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  public playEnhanceFail(): void {
    if (!this.enabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(145, now + 0.22);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playBossWarning(isFloorBoss: boolean): void {
    if (!this.enabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const pulses = isFloorBoss ? 3 : 2;
    for (let i = 0; i < pulses; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + i * 0.22;
      osc.frequency.setValueAtTime(isFloorBoss ? 140 : 185, t);
      osc.frequency.linearRampToValueAtTime(isFloorBoss ? 110 : 150, t + 0.18);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.21);
    }
  }

  public playVictory(): void {
    if (!this.enabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 739.99, 880, 1174.66].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }
}
