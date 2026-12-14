export class SlotSoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureCtx(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType, vol = 0.12, delay = 0, slideTo?: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  public playLeverPull(): void {
    this.tone(190, 0.09, 'sawtooth', 0.14, 0, 95);
    this.tone(320, 0.12, 'triangle', 0.12, 0.07, 520);
  }

  public playReelTick(): void {
    this.tone(620 + Math.random() * 140, 0.03, 'square', 0.045);
  }

  public playReelStop(colIndex: number): void {
    this.tone(150 + colIndex * 28, 0.08, 'triangle', 0.16, 0, 80);
  }

  public playNudge(): void {
    this.tone(420, 0.06, 'square', 0.09, 0, 660);
  }

  public playPaylineWin(linesCount: number, hasCrownJackpot: boolean): void {
    const notes = hasCrownJackpot
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
      : linesCount >= 2
      ? [440, 554.37, 659.25, 880]
      : [392, 493.88, 587.33];
    notes.forEach((n, idx) => {
      this.tone(n, 0.18, 'triangle', 0.14, idx * 0.065);
    });
  }

  public playNoMatch(): void {
    this.tone(210, 0.12, 'sawtooth', 0.08, 0, 140);
  }

  public playAbsorb(): void {
    this.tone(330, 0.12, 'sine', 0.13, 0, 660);
    this.tone(660, 0.18, 'triangle', 0.12, 0.08, 880);
  }

  public playPromote(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, 0.22, 'triangle', 0.15, i * 0.07);
    });
  }

  public playHit(isCrit = false): void {
    if (isCrit) {
      this.tone(480, 0.07, 'sawtooth', 0.08, 0, 180);
    } else {
      this.tone(240 + Math.random() * 80, 0.04, 'triangle', 0.045, 0, 110);
    }
  }

  public playWaveClear(): void {
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      this.tone(f, 0.2, 'sine', 0.13, i * 0.08);
    });
  }
}
