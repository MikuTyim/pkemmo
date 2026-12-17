/** 程序化音效：不加载任何外部音频资源 */

type OscType = OscillatorType;

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private volume = 0.6;

  setVolume(percent: number): void {
    this.volume = Math.max(0, Math.min(1, percent / 100));
    if (this.master) this.master.gain.value = this.volume * 0.5;
  }

  private ensure(): AudioContext | null {
    if (this.volume <= 0) return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume * 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    dur = 0.12,
    type: OscType = 'sine',
    gain = 0.18,
    delay = 0,
    slideTo?: number
  ): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  tap(): void {
    this.tone(540, 0.07, 'triangle', 0.12);
  }

  flip(): void {
    this.tone(420, 0.08, 'sine', 0.14);
  }

  match(): void {
    this.tone(660, 0.12, 'sine', 0.16);
    this.tone(990, 0.16, 'sine', 0.12, 0.08);
  }

  miss(): void {
    this.tone(180, 0.16, 'sine', 0.1);
  }

  hit(step = 0): void {
    const base = 620 + Math.min(8, step) * 35;
    this.tone(base, 0.09, 'triangle', 0.13);
    this.tone(base * 1.5, 0.07, 'sine', 0.07, 0.03);
  }

  feed(): void {
    this.tone(392, 0.14, 'sine', 0.14);
    this.tone(523, 0.16, 'sine', 0.12, 0.1);
  }

  levelUp(): void {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.28, 'sine', 0.13, i * 0.11));
  }

  goal(): void {
    [659, 784, 988, 1318].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.12, i * 0.1));
  }

  error(): void {
    this.tone(200, 0.18, 'sawtooth', 0.05, 0, 150);
  }

  close(): void {
    this.tone(320, 0.1, 'sine', 0.08);
  }
}

export const audio = new AudioEngine();
