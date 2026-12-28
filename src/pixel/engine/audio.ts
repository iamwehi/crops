/** Every sound is synthesised: there are no audio files. */
export type Sfx = 'blip' | 'move' | 'ok' | 'swing' | 'hit' | 'clang' | 'die' | 'hurt' | 'dash' | 'burst' | 'shot' | 'deflect' | 'hush' | 'lamp' | 'wave' | 'win' | 'lose' | 'seal';
type Tune = 'day' | 'night' | 'boss' | null;

const NOTE = (n: number): number => 440 * 2 ** ((n - 69) / 12);
const TUNES: Record<'day' | 'night' | 'boss', { step: number; bass: number[]; lead: number[] }> = {
  day: { step: 0.36, bass: [45, 0, 0, 0, 52, 0, 0, 0, 41, 0, 0, 0, 48, 0, 0, 0], lead: [69, 0, 72, 0, 0, 76, 0, 0, 74, 0, 72, 0, 0, 0, 67, 0, 69, 0, 0, 0, 64, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  night: { step: 0.155, bass: [38, 0, 38, 0, 45, 0, 38, 0, 34, 0, 34, 0, 41, 0, 36, 0], lead: [62, 0, 65, 69, 0, 65, 0, 62, 61, 0, 65, 70, 0, 65, 0, 61, 62, 0, 69, 74, 0, 72, 0, 69, 70, 69, 0, 65, 64, 0, 61, 0] },
  boss: { step: 0.125, bass: [33, 33, 0, 33, 36, 0, 33, 0, 32, 32, 0, 32, 39, 0, 38, 0], lead: [69, 0, 68, 69, 0, 0, 76, 0, 75, 0, 72, 0, 68, 0, 0, 0, 69, 72, 76, 81, 0, 80, 0, 76, 75, 0, 72, 68, 0, 64, 0, 0] },
};

const KEY = 'crops.pixel.sound';

export class Audio {
  private ac: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private tune: Tune = null;
  private step = 0;
  private next = 0;
  muted = false;
  /** Music off, everything else as it was. */
  quiet = false;
  constructor() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { muted?: boolean; quiet?: boolean } | null;
      this.muted = !!s?.muted;
      this.quiet = !!s?.quiet;
    } catch {
      // Unreadable: with everything on.
    }
  }
  private keep(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify({ muted: this.muted, quiet: this.quiet }));
    } catch (e) {
      console.warn('Could not keep the sound settings', e);
    }
  }

  /** Browsers only let sound start from a key press or click. A phone also stops it for a call, and wants to be asked again. */
  unlock(): void {
    if (this.ac) return void (this.ac.state !== 'running' && this.ac.resume());
    const ac = (this.ac = new AudioContext());
    this.out = ac.createGain();
    this.out.gain.value = this.muted ? 0 : 0.5;
    this.out.connect(ac.destination);
    this.noise = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  toggle(): void {
    this.muted = !this.muted;
    if (this.out) this.out.gain.value = this.muted ? 0 : 0.5;
    this.keep();
  }
  toggleMusic(): void {
    this.quiet = !this.quiet;
    this.keep();
  }
  private tone(f: number, to: number, len: number, vol: number, type: OscillatorType = 'square', at = 0): void {
    if (!this.ac || !this.out) return;
    const t = this.ac.currentTime + at;
    const o = this.ac.createOscillator();
    const g = this.ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + len);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + len);
  }
  private hiss(len: number, vol: number, freq: number): void {
    if (!this.ac || !this.out || !this.noise) return;
    const t = this.ac.currentTime;
    const s = this.ac.createBufferSource();
    const f = this.ac.createBiquadFilter();
    const g = this.ac.createGain();
    s.buffer = this.noise;
    f.type = 'bandpass';
    f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + len);
    s.connect(f).connect(g).connect(this.out);
    s.start(t);
    s.stop(t + len);
  }
  play(s: Sfx): void {
    switch (s) {
      case 'blip': return this.tone(520, 480, 0.025, 0.03);
      case 'move': return this.tone(330, 360, 0.04, 0.06);
      case 'ok': return this.tone(440, 660, 0.08, 0.08);
      case 'swing': return this.hiss(0.1, 0.25, 2400);
      case 'hit': this.hiss(0.08, 0.4, 900); return this.tone(240, 90, 0.1, 0.16);
      case 'clang': this.tone(1400, 1250, 0.12, 0.07); return this.tone(1870, 1800, 0.16, 0.05);
      case 'die': this.hiss(0.25, 0.25, 600); return this.tone(500, 60, 0.3, 0.12, 'triangle');
      case 'hurt': this.hiss(0.15, 0.4, 400); return this.tone(180, 50, 0.25, 0.22, 'sawtooth');
      case 'dash': return this.hiss(0.14, 0.2, 1200);
      case 'burst': this.hiss(0.45, 0.45, 700); [62, 69, 74, 81].forEach((n, i) => this.tone(NOTE(n), NOTE(n), 0.5, 0.09, 'triangle', i * 0.04)); return;
      case 'shot': return this.tone(900, 300, 0.12, 0.08);
      case 'deflect': return this.tone(700, 1500, 0.1, 0.12);
      case 'hush': return this.tone(140, 55, 0.6, 0.2, 'sine');
      case 'lamp': return this.tone(150, 110, 0.09, 0.1, 'triangle');
      case 'wave': this.tone(NOTE(50), NOTE(49), 0.7, 0.14, 'sawtooth'); return this.tone(NOTE(57), NOTE(56), 0.7, 0.1, 'sawtooth');
      case 'win': return [62, 66, 69, 74].forEach((n, i) => this.tone(NOTE(n), NOTE(n), 0.4, 0.12, 'triangle', i * 0.12));
      case 'lose': return [62, 58, 55, 50].forEach((n, i) => this.tone(NOTE(n), NOTE(n) * 0.97, 0.5, 0.12, 'triangle', i * 0.2));
      case 'seal': this.hiss(0.12, 0.5, 200); return this.tone(110, 45, 0.3, 0.3, 'sine');
    }
  }
  music(t: Tune): void {
    if (this.tune === t) return;
    this.tune = t;
    this.step = 0;
    this.next = 0;
  }
  /** Schedules the next notes a little ahead of time; call every frame. */
  frame(): void {
    if (!this.ac || !this.tune || this.quiet || this.ac.state !== 'running') return;
    const t = TUNES[this.tune];
    const now = this.ac.currentTime;
    if (this.next < now) this.next = now + 0.05;
    while (this.next < now + 0.15) {
      const at = this.next - now;
      const b = t.bass[this.step % t.bass.length]!;
      const l = t.lead[this.step % t.lead.length]!;
      if (b) this.tone(NOTE(b), NOTE(b), t.step * 1.8, 0.09, 'triangle', at);
      if (l) this.tone(NOTE(l), NOTE(l), t.step * 1.5, this.tune === 'day' ? 0.025 : 0.03, 'square', at);
      this.step++;
      this.next += t.step;
    }
  }
}
