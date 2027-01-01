// Every sound is made here from noise and tones. No audio files, so nothing to license.
type Name = 'shot' | 'hit' | 'thud' | 'card' | 'belt' | 'dodge' | 'call' | 'tick' | 'held' | 'cut' | 'go' | 'empty';

export class Sound {
  ctx: AudioContext | OfflineAudioContext | null = null;
  out: GainNode | null = null;
  on = localStorage.getItem('nil-mute') !== '1';
  private hum: GainNode | null = null;
  private hiss: AudioBuffer | null = null;

  /** Browsers only allow sound after a click or key. */
  wake(ctx?: OfflineAudioContext): void {
    if (this.ctx) { if (this.ctx instanceof AudioContext && this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const c = (this.ctx = ctx ?? new AudioContext());
    const squeeze = c.createDynamicsCompressor(); squeeze.connect(c.destination);
    this.out = c.createGain(); this.out.gain.value = this.on ? 0.8 : 0; this.out.connect(squeeze);
    const b = (this.hiss = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // A hall full of people, far away.
    const n = c.createBufferSource(); n.buffer = b; n.loop = true; n.playbackRate.value = 0.6;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.7;
    this.hum = c.createGain(); this.hum.gain.value = 0.035;
    n.connect(f).connect(this.hum).connect(this.out); n.start();
  }

  mute(): void {
    this.on = !this.on; localStorage.setItem('nil-mute', this.on ? '0' : '1');
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(this.on ? 0.8 : 0, this.ctx.currentTime, 0.03);
  }

  crowd(k: number): void { if (this.hum && this.ctx) this.hum.gain.setTargetAtTime(0.03 + k * 0.07, this.ctx.currentTime, 0.4); }

  private tone(type: OscillatorType, from: number, to: number, len: number, vol: number, at = 0): void {
    const c = this.ctx!, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(this.out!); o.start(t); o.stop(t + len + 0.02);
  }
  private air(freq: number, to: number, len: number, vol: number, at = 0, q = 1): void {
    const c = this.ctx!, t = c.currentTime + at, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    n.buffer = this.hiss; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    n.connect(f).connect(g).connect(this.out!); n.start(t, Math.random()); n.stop(t + len + 0.02);
  }

  play(n: Name): void {
    if (!this.ctx || !this.out) return;
    const bell = (f: number, at: number, v = 0.16, len = 0.5) => { this.tone('sine', f, f, len, v, at); this.tone('sine', f * 2.76, f * 2.76, len * 0.4, v * 0.25, at); };
    switch (n) {
      case 'shot': this.tone('sine', 190, 52, 0.17, 0.8); this.air(900, 180, 0.15, 0.55); break;
      case 'hit': this.air(2300, 600, 0.1, 0.8, 0, 0.8); this.tone('triangle', 330, 880, 0.16, 0.22, 0.02); break;
      case 'thud': this.tone('sine', 120, 60, 0.1, 0.4); this.air(500, 200, 0.08, 0.3); break;
      case 'card': this.air(700, 220, 0.24, 0.6, 0, 0.6); break;
      case 'dodge': this.air(600, 2600, 0.18, 0.32, 0, 2); break;
      case 'belt': this.tone('square', 1500, 900, 0.05, 0.24); this.air(900, 4200, 0.32, 0.5, 0.05, 3); this.tone('square', 700, 420, 0.07, 0.3, 0.36); break;
      case 'empty': this.tone('square', 260, 210, 0.04, 0.07); break;
      case 'tick': this.tone('square', 1050, 1050, 0.04, 0.12); break;
      case 'go': bell(523, 0); bell(784, 0.12); break;
      case 'call': bell(784, 0, 0.3, 0.9); bell(622, 0.34, 0.3, 1.1); break;
      case 'cut': [392, 523, 659, 784].forEach((f, i) => { this.tone('triangle', f, f, 0.2, 0.24, i * 0.085); }); bell(1046, 0.36, 0.26, 0.9); break;
      case 'held': [523, 523, 659, 784, 1046].forEach((f, i) => { this.tone('sawtooth', f, f, 0.24, 0.1, i * 0.13); this.tone('triangle', f / 2, f / 2, 0.24, 0.22, i * 0.13); }); bell(1568, 0.66, 0.24, 1.2); break;
    }
  }
}
