"use client";

/**
 * Efectos de sonido generados con Web Audio API. Sin archivos.
 * Hay que llamar a unlock() desde un gesto del usuario (el botón "Comenzar").
 */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;

export function unlock() {
  if (typeof window === "undefined") return;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
  }
  void ctx.resume();
}

function ready(): { ctx: AudioContext; out: GainNode } | null {
  if (!ctx || !master || ctx.state !== "running") return null;
  return { ctx, out: master };
}

function noiseBuffer(c: AudioContext) {
  if (noise) return noise;
  const len = c.sampleRate * 3;
  noise = c.createBuffer(1, len, c.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noise;
}

function noiseSource(c: AudioContext) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  return src;
}

function env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

const freq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/** Barrido de aire para las entradas. */
export function whoosh(duration = 1.3) {
  const r = ready();
  if (!r) return;
  const { ctx: c, out } = r;
  const t = c.currentTime;
  const src = noiseSource(c);
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = 1.2;
  bp.frequency.setValueAtTime(250, t);
  bp.frequency.exponentialRampToValueAtTime(3500, t + duration * 0.7);
  bp.frequency.exponentialRampToValueAtTime(800, t + duration);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.5, t + duration * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  src.connect(bp).connect(g).connect(out);
  src.start(t, Math.random(), duration);
}

/** Arpegio brillante, tipo "magia". */
export function shimmer() {
  const r = ready();
  if (!r) return;
  const { ctx: c, out } = r;
  const notes = [84, 88, 91, 96, 100, 103];
  notes.forEach((n, i) => {
    const t = c.currentTime + i * 0.07;
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.value = freq(n);
    const g = c.createGain();
    env(g, t, 0.12, 0.01, 1.4);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 1.6);
  });
}

/** Tic corto para el reflector y la cuenta regresiva. */
export function tick(pitch = 1) {
  const r = ready();
  if (!r) return;
  const { ctx: c, out } = r;
  const t = c.currentTime;
  const o = c.createOscillator();
  o.type = "triangle";
  o.frequency.setValueAtTime(900 * pitch, t);
  o.frequency.exponentialRampToValueAtTime(500 * pitch, t + 0.08);
  const g = c.createGain();
  env(g, t, 0.25, 0.003, 0.12);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.2);
}

/** Golpe grave. */
export function boom(gain = 1) {
  const r = ready();
  if (!r) return;
  const { ctx: c, out } = r;
  const t = c.currentTime;
  const o = c.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(140, t);
  o.frequency.exponentialRampToValueAtTime(38, t + 0.9);
  const g = c.createGain();
  env(g, t, gain, 0.005, 1.1);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 1.2);
}

/** Redoble de tambor con crescendo. */
export function drumroll(duration = 4) {
  const r = ready();
  if (!r) return;
  const { ctx: c, out } = r;
  const start = c.currentTime + 0.02;
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1700;
  bp.Q.value = 0.7;
  bp.connect(out);
  let t = start;
  while (t < start + duration) {
    const p = (t - start) / duration;
    const interval = 0.075 - 0.04 * p + (Math.random() - 0.5) * 0.008;
    const src = noiseSource(c);
    const g = c.createGain();
    env(g, t, 0.06 + 0.5 * p * p, 0.002, 0.07);
    src.connect(g).connect(bp);
    src.start(t, Math.random() * 2, 0.12);
    t += interval;
  }
  // Timbal de fondo que sube
  const o = c.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(55, start);
  o.frequency.linearRampToValueAtTime(75, start + duration);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(0.35, start + duration);
  g.gain.exponentialRampToValueAtTime(0.0001, start + duration + 0.1);
  o.connect(g).connect(out);
  o.start(start);
  o.stop(start + duration + 0.2);
}

/** Platillo + golpe, para la revelación. */
export function crash() {
  const r = ready();
  if (!r) return;
  const { ctx: c, out } = r;
  const t = c.currentTime;
  const src = noiseSource(c);
  const hp = c.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 3500;
  const g = c.createGain();
  env(g, t, 0.55, 0.004, 2.6);
  src.connect(hp).connect(g).connect(out);
  src.start(t, 0, 2.8);
  boom(1);
}

/** Fanfarria de metales sintéticos. */
export function fanfare() {
  const r = ready();
  if (!r) return;
  const { ctx: c, out } = r;
  const seq: [number[], number, number][] = [
    // [notas midi, inicio, duración]
    [[67], 0, 0.16],
    [[67], 0.18, 0.16],
    [[67], 0.36, 0.16],
    [[72, 76, 79], 0.56, 1.6],
  ];
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 2600;
  lp.connect(out);
  for (const [notes, at, dur] of seq) {
    for (const n of notes) {
      for (const detune of [-7, 7]) {
        const t = c.currentTime + at;
        const o = c.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = freq(n);
        o.detune.value = detune;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.08, t + 0.03);
        g.gain.setValueAtTime(0.08, t + dur * 0.7);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(lp);
        o.start(t);
        o.stop(t + dur + 0.05);
      }
    }
  }
}
