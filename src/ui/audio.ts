import { settings } from './settings';

/** Tiny procedural sound effects (Web Audio). Rate-limited so big fights don't turn to noise. */
class Sfx {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  noise: AudioBuffer | null = null;
  private last: Record<string, number> = {};

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx!.createGain();
    this.master.gain.value = 0.35;
    this.master.connect(this.ctx!.destination);
    const len = this.ctx!.sampleRate * 0.5;
    this.noise = this.ctx!.createBuffer(1, len, this.ctx!.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  private ok(key: string, gapMs: number): boolean {
    if (settings.muted || !this.ctx || this.ctx.state !== 'running') return false;
    const now = performance.now();
    if ((this.last[key] ?? 0) + gapMs > now) return false;
    this.last[key] = now;
    return true;
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), c.currentTime + dur);
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    o.connect(g).connect(this.master!);
    o.start();
    o.stop(c.currentTime + dur + 0.02);
  }

  private hiss(dur: number, vol: number, freq: number): void {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    s.connect(f).connect(g).connect(this.master!);
    s.start();
    s.stop(c.currentTime + dur);
  }

  shot(type: string): void {
    if (!this.ok('shot' + type, 70)) return;
    if (type === 'pierce') this.tone(1400 + Math.random() * 300, 0.05, 'square', 0.04, 0.5);
    else if (type === 'arcane') this.tone(700 + Math.random() * 200, 0.12, 'sine', 0.06, 1.6);
    else this.tone(180, 0.12, 'triangle', 0.08, 0.5);
  }
  boom(big = false): void {
    if (!this.ok('boom', big ? 90 : 140)) return;
    this.hiss(big ? 0.4 : 0.2, big ? 0.3 : 0.15, big ? 700 : 1200);
  }
  clink(): void {
    if (!this.ok('clink', 160)) return;
    this.tone(3200, 0.05, 'triangle', 0.05, 1.2);
  }
  death(big = false): void {
    if (!this.ok('death', 90)) return;
    this.tone(big ? 220 : 520, big ? 0.35 : 0.12, 'sawtooth', 0.05, 0.3);
  }
  wave(): void {
    if (!this.ok('wave', 500)) return;
    this.tone(330, 0.25, 'triangle', 0.12);
    setTimeout(() => this.ctx && this.tone(495, 0.3, 'triangle', 0.1), 120);
  }
  click(): void {
    if (!this.ok('click', 40)) return;
    this.tone(900, 0.04, 'square', 0.04);
  }
  buy(): void {
    if (!this.ok('buy', 60)) return;
    this.tone(660, 0.06, 'square', 0.05, 1.5);
  }
  error(): void {
    if (!this.ok('err', 150)) return;
    this.tone(160, 0.15, 'square', 0.06);
  }
  win(): void {
    if (!this.ok('end', 1000)) return;
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.ctx && this.tone(f, 0.3, 'triangle', 0.12), i * 140));
  }
  lose(): void {
    if (!this.ok('end', 1000)) return;
    [392, 330, 262, 196].forEach((f, i) => setTimeout(() => this.ctx && this.tone(f, 0.35, 'triangle', 0.12), i * 180));
  }
}
export const sfx = new Sfx();
