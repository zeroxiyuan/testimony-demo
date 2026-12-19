/**
 * 极轻的音效：全部用 WebAudio 现场合成，不引入任何素材。
 * 纸、印、铃 —— 音量压得很低，只是让点击有触感。静音开关会写进存档。
 */
export class Sfx {
  enabled: boolean;
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  constructor(enabled = true) {
    this.enabled = enabled;
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (on) this.unlock();
  }

  unlock(): void {
    const ctx = this.context();
    if (ctx && ctx.state === 'suspended') void ctx.resume();
  }

  private context(): AudioContext | null {
    if (!this.enabled) return null;
    if (this.ctx) return this.ctx;
    const w = window as Window & { webkitAudioContext?: typeof AudioContext };
    const Ctor = window.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
    } catch {
      return null;
    }
    return this.ctx;
  }

  private noise(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const length = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x2545f491;
    for (let i = 0; i < length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 0xffffffff) * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private burst(opts: { dur: number; freq: number; q?: number; gain: number; type?: BiquadFilterType }): void {
    const ctx = this.context();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise(ctx);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.type ?? 'bandpass';
    filter.frequency.value = opts.freq;
    filter.Q.value = opts.q ?? 1.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(opts.gain, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.dur);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + opts.dur + 0.02);
  }

  private tone(opts: { freq: number; dur: number; gain: number; type?: OscillatorType; to?: number }): void {
    const ctx = this.context();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(opts.freq, now);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, now + opts.dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(opts.gain, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + opts.dur + 0.02);
  }

  /** 翻纸 / 落笔。 */
  tick(): void {
    this.burst({ dur: 0.06, freq: 1900, q: 0.9, gain: 0.018 });
  }

  /** 印章压在纸上。 */
  stamp(): void {
    this.burst({ dur: 0.16, freq: 420, q: 0.7, gain: 0.06 });
    this.tone({ freq: 96, to: 58, dur: 0.22, gain: 0.05 });
  }

  /** 证据对上了，或者有人被钉住。 */
  chime(): void {
    this.tone({ freq: 520, dur: 0.28, gain: 0.025 });
    window.setTimeout(() => this.tone({ freq: 780, dur: 0.32, gain: 0.018 }), 90);
  }

  /** 不能这么做。 */
  deny(): void {
    this.tone({ freq: 150, to: 110, dur: 0.16, gain: 0.035, type: 'triangle' });
  }

  /** 翻卷宗、换屏。 */
  page(): void {
    this.burst({ dur: 0.22, freq: 900, q: 0.5, gain: 0.03, type: 'lowpass' });
  }
}
