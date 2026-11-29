// The learner recap's sound, in the style of the platform promo films: a warm pad, electric piano,
// marimba and bass on D - Bm - G - A at 120 bpm, drums that build in, and soft effects on the exact
// moments. All generated with the Web Audio API (no audio files, nothing to license). Browsers only
// allow sound that starts from a tap, so `unlockRecapSound` is called in the tap that opens the story.

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let verb: ConvolverNode | null = null;
let music: GainNode | null = null;
let hiss: AudioBuffer | null = null;
let loop: ReturnType<typeof setTimeout> | null = null;

/** Starts (or wakes) the audio, inside a tap. */
export function unlockRecapSound() {
  if (typeof window === 'undefined') return;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
    out = ctx.createGain();
    out.gain.value = 0.9;
    out.connect(ctx.destination);
    // A short, soft room: a decaying noise impulse.
    const len = ctx.sampleRate * 2.2, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    verb = ctx.createConvolver();
    verb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    verb.connect(wet); wet.connect(out);
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'F#5' to Hz. */
const hz = (n: string) => {
  const m = /^([A-G])(#?)(\d)$/.exec(n)!;
  return 440 * Math.pow(2, (NOTE[m[1]] + (m[2] ? 1 : 0) + (+m[3] + 1) * 12 - 69) / 12);
};
const v = (vel: number) => vel / 127;

/** One voice: oscillators into an envelope, sent dry and (optionally) to the room. */
function voice(t: number, dest: AudioNode, parts: { type: OscillatorType; mult: number; level: number; decay?: number }[], o: { freq: number; dur: number; gain: number; attack?: number; release?: number; cutoff?: number; rev?: number; pan?: number }) {
  if (!ctx) return;
  const env = ctx.createGain(), { attack = 0.005, release = 0.3 } = o;
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(o.gain, t + attack);
  env.gain.setTargetAtTime(0, t + Math.max(attack, o.dur), release / 3);
  let tail: AudioNode = env;
  if (o.cutoff) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.cutoff; env.connect(f); tail = f; }
  if (o.pan) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; tail.connect(p); tail = p; }
  tail.connect(dest);
  if (o.rev && verb) { const s = ctx.createGain(); s.gain.value = o.rev; tail.connect(s); s.connect(verb); }
  const end = t + Math.max(attack, o.dur) + release + 0.2;
  parts.forEach(p => {
    const osc = ctx!.createOscillator(), g = ctx!.createGain();
    osc.type = p.type; osc.frequency.value = o.freq * p.mult;
    g.gain.setValueAtTime(p.level, t);
    if (p.decay) g.gain.setTargetAtTime(0, t, p.decay);
    osc.connect(g); g.connect(env); osc.start(t); osc.stop(end);
  });
}

const pad = (t: number, n: string, dur: number, vel: number, dest: AudioNode) =>
  voice(t, dest, [{ type: 'sawtooth', mult: 1, level: 0.5 }, { type: 'sawtooth', mult: 1.006, level: 0.5 }, { type: 'triangle', mult: 0.5, level: 0.6 }],
    { freq: hz(n), dur, gain: v(vel) * 0.05, attack: 0.35, release: 1, cutoff: 1400, rev: 0.6 });
const ep = (t: number, n: string, dur: number, vel: number, dest: AudioNode) =>
  voice(t, dest, [{ type: 'sine', mult: 1, level: 1 }, { type: 'sine', mult: 2, level: 0.35, decay: 0.12 }, { type: 'sine', mult: 7, level: 0.08, decay: 0.03 }],
    { freq: hz(n), dur, gain: v(vel) * 0.11, release: 0.8, rev: 0.4 });
const bass = (t: number, n: string, dur: number, vel: number, dest: AudioNode) =>
  voice(t, dest, [{ type: 'sine', mult: 1, level: 1 }, { type: 'triangle', mult: 2, level: 0.25 }],
    { freq: hz(n), dur, gain: v(vel) * 0.28, attack: 0.01, release: 0.15, cutoff: 900 });
const mallet = (t: number, n: string, vel: number, dest: AudioNode) =>
  voice(t, dest, [{ type: 'sine', mult: 1, level: 1, decay: 0.16 }, { type: 'sine', mult: 3.93, level: 0.3, decay: 0.03 }],
    { freq: hz(n), dur: 0.5, gain: v(vel) * 0.3, release: 0.2, rev: 0.4, pan: 0.15 });

function noise(t: number, dur: number, dest: AudioNode, { gain = 0.2, filter = 'highpass' as BiquadFilterType, freq = 6000, q = 1, sweepTo = 0 } = {}) {
  if (!ctx) return;
  // One two-second noise buffer, made once and played from a random point: making a fresh one for
  // every hi-hat made phones stutter.
  if (!hiss) {
    hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = hiss; f.type = filter; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(0.02, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * Math.max(0, 1.9 - dur)); s.stop(t + dur + 0.05);
}

function kick(t: number, vel: number, dest: AudioNode) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.1);
  g.gain.setValueAtTime(v(vel) * 0.7, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.35);
}
const hat = (t: number, open: boolean, dest: AudioNode) => noise(t, open ? 0.18 : 0.04, dest, { gain: open ? 0.035 : 0.05, freq: 8000 });
const snare = (t: number, dest: AudioNode) => {
  noise(t, 0.16, dest, { gain: 0.12, filter: 'bandpass', freq: 2200, q: 0.7 });
  if (ctx) voice(t, dest, [{ type: 'triangle', mult: 1, level: 1, decay: 0.03 }], { freq: 190, dur: 0.05, gain: 0.12, release: 0.05 });
};
const crash = (t: number, dest: AudioNode) => noise(t, 1.6, dest, { gain: 0.08, freq: 5000 });

// D - Bm - G - A, one chord a bar.
const PROG: [string, string[]][] = [['D2', ['D3', 'F#3', 'A3']], ['B1', ['B2', 'D3', 'F#3']], ['G1', ['G2', 'B2', 'D3']], ['A1', ['A2', 'C#3', 'E3']]];
const MELODY = ['F#5', 'D5', 'A4', 'E5'];
const BEAT = 0.5, STEP = BEAT / 2;

// Bar 0 is a soft intro, light drums join at bar 1, the full beat and the marimba at bar 4.
function bar(t: number, i: number, dest: AudioNode) {
  const [b, ch] = PROG[i % 4];
  ch.forEach(n => pad(t, n, BEAT * 4, i === 0 ? 40 : 48, dest));
  if (i === 0) { ['A4', 'D5', 'F#5', 'E5'].forEach((n, k) => mallet(t + 0.15 + k * BEAT, n, 46, dest)); return; }
  bass(t, b, BEAT * 3.5, 68, dest);
  const full = i >= 4;
  for (let s = 0; s < 8; s++) {
    const at = t + s * STEP;
    if (s === 0 || s === 4) kick(at, 70, dest);
    if (full ? s % 2 === 1 || s === 2 || s === 6 : s === 2 || s === 6) hat(at, full && s % 2 === 1, dest);
    if (full && s === 4) snare(at, dest);
    // 'x.x.X.x.'
    if (full && s % 2 === 0) mallet(at, MELODY[(s / 2) % 4], s === 4 ? 58 : 48, dest);
  }
}

/** Fades the music in and keeps it looping until `stopMusic`. */
export function startMusic() {
  if (!ctx || !out || loop) return;
  music = ctx.createGain();
  music.gain.setValueAtTime(0, ctx.currentTime);
  music.gain.linearRampToValueAtTime(1, ctx.currentTime + 1);
  music.connect(out);
  const dest = music;
  let next = ctx.currentTime + 0.05, i = 0;
  const schedule = () => {
    if (!ctx) return;
    while (next < ctx.currentTime + BEAT * 6) { bar(next, i++, dest); next += BEAT * 4; }
    loop = setTimeout(schedule, 200);
  };
  schedule();
}

/** Fades the music out. */
export function stopMusic() {
  if (loop) clearTimeout(loop);
  loop = null;
  if (ctx && music) {
    const m = music;
    m.gain.cancelScheduledValues(ctx.currentTime);
    m.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
    setTimeout(() => m.disconnect(), 2500);
  }
  music = null;
}

/** A pop, k steps up the scale. */
function popAt(t: number, k: number) {
  if (!ctx || !out) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(700 * Math.pow(2, (k * 2) / 12), t); o.frequency.exponentialRampToValueAtTime(260, t + 0.09);
  g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.15);
}

const now = () => ctx!.currentTime;

/** The effects, played now. */
export const recapFx = {
  /** The camera gliding to a card; longer for the pull-back. */
  whoosh(dur = 0.6) { if (ctx && out) noise(now(), dur, out, { gain: dur > 1 ? 0.12 : 0.09, filter: 'bandpass', freq: 500, sweepTo: 3500, q: 0.9 }); },
  /** A card's stickers popping in. */
  pop() { if (ctx) [0, 0.18].forEach((d, k) => popAt(now() + d, k)); },
  /** Numbers counting up, landing on a ding. */
  ticks() {
    if (!ctx || !out) return;
    for (let k = 0; k < 12; k++) voice(now() + k * 0.075, out, [{ type: 'square', mult: 1, level: 1 }], { freq: 2400, dur: 0.008, gain: 0.025, release: 0.02, cutoff: 5000 });
    voice(now() + 0.95, out, [{ type: 'sine', mult: 1, level: 1, decay: 0.35 }, { type: 'sine', mult: 2.76, level: 0.25, decay: 0.08 }], { freq: hz('A5'), dur: 0.6, gain: 0.12, release: 0.6, rev: 0.5 });
  },
  /** The pull-back: a marimba run up into a sparkle. */
  sparkle() {
    if (!ctx || !out) return;
    ['D5', 'E5', 'F#5', 'A5', 'B5', 'D6'].forEach((n, k) => mallet(now() + k * 0.12, n, 52 + k * 4, out!));
    for (let k = 0; k < 12; k++) voice(now() + 0.7 + Math.random() * 0.6, out, [{ type: 'sine', mult: 1, level: 1 }], { freq: hz('D6') * Math.pow(2, Math.floor(Math.random() * 12) / 12), dur: 0.04, gain: 0.04, release: 0.4, rev: 0.6 });
    noise(now() + 0.7, 0.9, out, { gain: 0.03, freq: 7000 });
  },
  /** Your card: the promo's lockup hit, a D major chord with a kick and a crash, then three pops. */
  finale() {
    if (!ctx || !out) return;
    const t = now();
    ['D3', 'A3', 'D4', 'F#4'].forEach(n => pad(t, n, 3, 84, out!));
    ['D4', 'F#4', 'A4', 'E5'].forEach(n => ep(t, n, 2.2, 72, out!));
    bass(t, 'D2', 2.4, 84, out);
    kick(t, 94, out); crash(t, out);
    [0.2, 0.38, 0.56].forEach((d, k) => popAt(t + d, k));
  },
};
