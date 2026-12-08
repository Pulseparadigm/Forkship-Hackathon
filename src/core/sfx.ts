/**
 * Synthesised audio: every sound effect and the music loop are generated with
 * the Web Audio API at runtime. No audio files, no licences, nothing to fail
 * to load. If Web Audio is unavailable the game simply stays silent.
 *
 *   playSfx('jump')      one-shot effect
 *   music.start()        looping chiptune bed (call after a user gesture)
 *   toggleMute()         persisted to localStorage (`M` in game)
 */

const MUTE_KEY = 'decodify.muted.v1';

export type SfxName =
  | 'jump'
  | 'coin'
  | 'shard'
  | 'stomp'
  | 'hurt'
  | 'die'
  | 'spring'
  | 'dash'
  | 'phase'
  | 'jammed'
  | 'checkpoint'
  | 'win'
  | 'select'
  | 'laser';

interface Tone {
  /** Start frequency, Hz. */
  f: number;
  /** End frequency, Hz (pitch slide). Defaults to `f`. */
  to?: number;
  /** Seconds after "now" to start. */
  at?: number;
  /** Duration, s. */
  d: number;
  type?: OscillatorType;
  /** Peak gain 0..1. */
  v?: number;
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let muted = readMuted();

function readMuted(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Lazily create the audio graph. Returns null when audio is unsupported. */
function audio(): AudioContext | null {
  if (ctx) return ctx;
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.22;
    musicBus.connect(master);
  } catch {
    ctx = null;
  }
  return ctx;
}

/** Browsers start audio suspended until a gesture. Call from any input handler. */
export function unlockAudio(): void {
  const ac = audio();
  if (ac && ac.state === 'suspended') void ac.resume().catch(() => undefined);
}

export function isMuted(): boolean {
  return muted;
}

export function toggleMute(): boolean {
  muted = !muted;
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // private mode: the toggle still works for this session
  }
  if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.02);
  return muted;
}

function tone(ac: AudioContext, out: AudioNode, t: Tone, base = ac.currentTime): void {
  const start = base + (t.at ?? 0);
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = t.type ?? 'square';
  osc.frequency.setValueAtTime(t.f, start);
  if (t.to !== undefined)
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, t.to), start + t.d);
  const peak = t.v ?? 0.25;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + t.d);
  osc.connect(gain).connect(out);
  osc.start(start);
  osc.stop(start + t.d + 0.02);
}

function noise(ac: AudioContext, out: AudioNode, d: number, v = 0.25, at = 0, hp = 800): void {
  if (!noiseBuffer) {
    noiseBuffer = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const start = ac.currentTime + at;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = hp;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(v, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + d);
  src.connect(filter).connect(gain).connect(out);
  src.start(start);
  src.stop(start + d + 0.02);
}

const RECIPES: Record<SfxName, (ac: AudioContext, out: AudioNode) => void> = {
  jump: (ac, out) => tone(ac, out, { f: 260, to: 560, d: 0.12, v: 0.18 }),
  coin: (ac, out) => {
    const pitch = 1 + (Math.random() - 0.5) * 0.08;
    tone(ac, out, { f: 988 * pitch, d: 0.06, v: 0.16 });
    tone(ac, out, { f: 1319 * pitch, at: 0.055, d: 0.14, v: 0.16 });
  },
  shard: (ac, out) => {
    [784, 988, 1175, 1568].forEach((f, i) =>
      tone(ac, out, { f, at: i * 0.06, d: 0.18, type: 'triangle', v: 0.22 }),
    );
  },
  stomp: (ac, out) => {
    tone(ac, out, { f: 420, to: 90, d: 0.14, v: 0.25 });
    noise(ac, out, 0.08, 0.18, 0, 1200);
  },
  hurt: (ac, out) => tone(ac, out, { f: 300, to: 120, d: 0.22, type: 'sawtooth', v: 0.2 }),
  die: (ac, out) => {
    tone(ac, out, { f: 520, to: 60, d: 0.6, type: 'sawtooth', v: 0.22 });
    noise(ac, out, 0.3, 0.15, 0.05, 400);
  },
  spring: (ac, out) => tone(ac, out, { f: 180, to: 900, d: 0.22, type: 'triangle', v: 0.25 }),
  dash: (ac, out) => {
    noise(ac, out, 0.14, 0.2, 0, 2400);
    tone(ac, out, { f: 700, to: 320, d: 0.1, type: 'triangle', v: 0.12 });
  },
  phase: (ac, out) => {
    tone(ac, out, { f: 440, to: 880, d: 0.09, type: 'square', v: 0.12 });
    tone(ac, out, { f: 660, to: 330, at: 0.05, d: 0.12, type: 'triangle', v: 0.14 });
  },
  jammed: (ac, out) => {
    tone(ac, out, { f: 140, d: 0.08, type: 'square', v: 0.15 });
    tone(ac, out, { f: 120, at: 0.09, d: 0.1, type: 'square', v: 0.15 });
  },
  checkpoint: (ac, out) => {
    [523, 659, 784].forEach((f, i) =>
      tone(ac, out, { f, at: i * 0.08, d: 0.2, type: 'triangle', v: 0.2 }),
    );
  },
  win: (ac, out) => {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
      tone(ac, out, { f, at: i * 0.09, d: 0.22, type: i < 4 ? 'square' : 'triangle', v: 0.16 }),
    );
  },
  select: (ac, out) => tone(ac, out, { f: 660, d: 0.05, v: 0.1 }),
  laser: (ac, out) => tone(ac, out, { f: 1800, to: 900, d: 0.08, type: 'sawtooth', v: 0.05 }),
};

export function playSfx(name: SfxName): void {
  const ac = audio();
  if (!ac || !master || muted || ac.state !== 'running') return;
  try {
    RECIPES[name](ac, master);
  } catch {
    // Never let audio break gameplay.
  }
}

/* ------------------------------------------------------------------ music */

/**
 * A tiny step sequencer: bass + arpeggio in A minor, 112 bpm, 4 bars. It is
 * scheduled slightly ahead of time with a lookahead timer (the standard Web
 * Audio pattern), so it keeps time even when the frame rate dips.
 */
const STEP = 60 / 112 / 4; // sixteenth note, seconds
const BASS = [45, 45, 52, 45, 41, 41, 48, 41, 43, 43, 50, 43, 40, 40, 47, 44];
const CHORDS = [
  [57, 60, 64],
  [53, 57, 60],
  [55, 59, 62],
  [52, 56, 59],
];

function midi(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

class Music {
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextTime = 0;
  private step = 0;

  get playing(): boolean {
    return this.timer !== null;
  }

  start(): void {
    const ac = audio();
    if (!ac || this.timer) return;
    this.nextTime = ac.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 50);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Lower the music (pause menu) without stopping it. */
  duck(on: boolean): void {
    if (musicBus && ctx) musicBus.gain.setTargetAtTime(on ? 0.07 : 0.22, ctx.currentTime, 0.1);
  }

  private schedule(): void {
    const ac = ctx;
    if (!ac || !musicBus) return;
    if (ac.state !== 'running') {
      this.nextTime = ac.currentTime + 0.1;
      return;
    }
    while (this.nextTime < ac.currentTime + 0.2) {
      this.playStep(ac, musicBus, this.step, this.nextTime);
      this.nextTime += STEP;
      this.step = (this.step + 1) % 64;
    }
  }

  private playStep(ac: AudioContext, out: AudioNode, step: number, time: number): void {
    const bar = Math.floor(step / 16);
    const inBar = step % 16;
    const base = time - ac.currentTime;

    if (inBar % 2 === 0) {
      const note = BASS[(bar * 4 + inBar / 4) % BASS.length] ?? 45;
      if (inBar % 4 === 0)
        tone(ac, out, { f: midi(note - 12), at: base, d: STEP * 3, type: 'triangle', v: 0.5 });
    }

    const chord = CHORDS[bar] ?? CHORDS[0];
    const arp = chord[inBar % chord.length] ?? 57;
    const octave = inBar >= 8 ? 12 : 0;
    tone(ac, out, { f: midi(arp + octave), at: base, d: STEP * 0.9, type: 'square', v: 0.09 });

    // Hi-hat on off-beats.
    if (inBar % 4 === 2) noise(ac, out, 0.04, 0.12, base, 6000);
  }
}

export const music = new Music();
