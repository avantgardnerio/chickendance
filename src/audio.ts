// Tiny WebAudio synth: every sound is generated, no audio files.

let ac: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
export let muted = false;

// Browsers only allow audio after a user gesture, so call this from input handlers.
export function unlockAudio() {
  if (!ac) {
    ac = new AudioContext();
    master = ac.createGain();
    master.gain.value = 0.35;
    master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.35;
}

type Tone = {
  type?: OscillatorType;
  f0: number; f1?: number; fPeak?: number; // start, end, optional mid-sweep peak
  dur: number; vol?: number; at?: number;
  formant?: number; q?: number;            // band-pass to make it sound throaty
};

function tone({ type = 'square', f0, f1 = f0, fPeak, dur, vol = 0.5, at = 0, formant, q = 4 }: Tone) {
  if (!ac || !master) return;
  const t = ac.currentTime + at;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  if (fPeak) osc.frequency.linearRampToValueAtTime(fPeak, t + dur * 0.35);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  let node: AudioNode = osc;
  if (formant) {
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = formant;
    bp.Q.value = q;
    osc.connect(bp);
    node = bp;
  }
  node.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur: number, freq: number, vol = 0.3, at = 0, sweepTo?: number) {
  if (!ac || !master || !noiseBuf) return;
  const t = ac.currentTime + at;
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  src.playbackRate.value = 0.5 + Math.random();
  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(freq, t);
  if (sweepTo) bp.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  bp.Q.value = 1.5;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(bp).connect(g).connect(master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

const jitter = (n: number) => n * (0.92 + Math.random() * 0.16);

// "buk" — the everyday chicken mutter
function buk(at = 0, pitch = 1, vol = 0.45) {
  tone({ type: 'sawtooth', f0: jitter(520 * pitch), f1: 300 * pitch, dur: 0.07, vol, at, formant: 1100, q: 3 });
}

// "BAWK" — a long, indignant squawk
function bawk(at = 0, pitch = 1, len = 0.22) {
  tone({ type: 'sawtooth', f0: 420 * pitch, fPeak: 760 * pitch, f1: 380 * pitch, dur: len, vol: 0.6, at, formant: 1300, q: 2.5 });
  tone({ type: 'square', f0: 840 * pitch, fPeak: 1500 * pitch, f1: 700 * pitch, dur: len, vol: 0.08, at });
}

export const sfx = {
  cluck() {
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) buk(i * 0.11, 0.9 + Math.random() * 0.2, 0.3);
  },
  hop() { buk(0, 1.15, 0.35); },
  flap() {
    noise(0.12, 900, 0.35, 0, 400);
    noise(0.1, 700, 0.25, 0.07, 300);
  },
  flutter() { noise(0.06, 1200, 0.12, 0, 600); },
  land() { noise(0.05, 300, 0.2); },
  step() { tone({ type: 'triangle', f0: 180, f1: 90, dur: 0.03, vol: 0.12 }); },
  peck() {
    tone({ type: 'square', f0: 2200, f1: 1200, dur: 0.025, vol: 0.2 });
    noise(0.03, 3000, 0.15);
  },
  gulp() {
    tone({ type: 'sine', f0: 300, fPeak: 650, f1: 200, dur: 0.12, vol: 0.5 });
    buk(0.12, 1.3, 0.2);
  },
  full() {
    [660, 880, 1100].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.12, vol: 0.25, at: i * 0.07 }));
  },
  // settling down onto the nest: soft broody purr
  settle() {
    for (let i = 0; i < 6; i++) tone({ type: 'sawtooth', f0: 210, f1: 180, dur: 0.05, vol: 0.18, at: i * 0.06, formant: 600, q: 5 });
  },
  strain(progress: number) {
    tone({ type: 'sawtooth', f0: 250 + progress * 300, f1: 230 + progress * 280, dur: 0.09, vol: 0.12, formant: 800 });
  },
  // the egg song: buk buk buk BA-GAWK!
  eggSong() {
    buk(0, 1); buk(0.16, 1); buk(0.32, 1.05);
    bawk(0.5, 1, 0.2);
    tone({ type: 'sawtooth', f0: 380, f1: 340, dur: 0.07, vol: 0.5, at: 0.75, formant: 1000 }); // "ba-"
    bawk(0.84, 1.15, 0.38); // "-GAWK!"
  },
  plop() { tone({ type: 'sine', f0: 500, f1: 120, dur: 0.15, vol: 0.5 }); },
  handWhoosh() { noise(0.9, 200, 0.25, 0, 900); },
  handGrab() { noise(0.08, 500, 0.4); tone({ type: 'triangle', f0: 160, f1: 80, dur: 0.1, vol: 0.4 }); },
  grubsDrop() { for (let i = 0; i < 4; i++) tone({ type: 'sine', f0: jitter(900), f1: 400, dur: 0.05, vol: 0.2, at: 0.15 + i * 0.05 }); },
  handAway() { noise(0.7, 900, 0.2, 0, 200); },

  // red-tailed hawk: a hoarse, descending "kee-eeeer"
  screech() {
    tone({ type: 'sawtooth', f0: 2600, fPeak: 3100, f1: 1400, dur: 0.9, vol: 0.25, formant: 2400, q: 2 });
    noise(0.9, 3000, 0.12, 0, 1500);
  },
  chitter() {
    for (let i = 0; i < 5; i++) tone({ type: 'square', f0: jitter(1500), f1: 900, dur: 0.04, vol: 0.15, at: i * 0.06, formant: 1600 });
  },
  hiss() { noise(0.35, 4000, 0.3, 0, 2500); },
  hurt() {
    bawk(0, 1.5, 0.15);
    bawk(0.14, 1.7, 0.25);
    noise(0.3, 1500, 0.25, 0, 500); // feathers everywhere
  },
  // big fluffy dog: a deep "ruh-WOOF"
  woof() {
    tone({ type: 'sawtooth', f0: 160, f1: 140, dur: 0.06, vol: 0.4, formant: 500, q: 3 });
    tone({ type: 'sawtooth', f0: jitter(240), fPeak: 300, f1: 130, dur: 0.2, vol: 0.7, at: 0.06, formant: 650, q: 2 });
    noise(0.15, 700, 0.15, 0.06, 300);
  },
  peep() {
    tone({ type: 'sine', f0: jitter(3200), fPeak: 4200, f1: 3000, dur: 0.09, vol: 0.12 });
  },
  crack() {
    noise(0.05, 3500, 0.4);
    noise(0.06, 2500, 0.3, 0.12);
    tone({ type: 'sine', f0: 3400, fPeak: 4400, f1: 3200, dur: 0.1, vol: 0.18, at: 0.3 }); // first peep
  },
  // cock-a-doodle-doooo: four syllables, the last one long and wobbly
  crow() {
    const sy: [number, number, number, number][] = [
      // at, start, peak, len
      [0, 500, 620, 0.12],
      [0.16, 620, 760, 0.12],
      [0.32, 700, 900, 0.16],
      [0.52, 800, 1000, 0.75],
    ];
    for (const [at, f0, peak, len] of sy) {
      tone({ type: 'sawtooth', f0, fPeak: peak, f1: f0 * 0.75, dur: len, vol: 0.55, at, formant: 1400, q: 2 });
      tone({ type: 'square', f0: f0 * 2, fPeak: peak * 2, f1: f0 * 1.5, dur: len, vol: 0.06, at });
    }
  },
  // the food call: quick, low "tuk"
  tuk() { tone({ type: 'sawtooth', f0: jitter(380), f1: 260, dur: 0.05, vol: 0.35, formant: 800, q: 4 }); },
  alarm() {
    tone({ type: 'sawtooth', f0: 600, fPeak: 1300, f1: 1100, dur: 0.45, vol: 0.45, formant: 1500, q: 2 });
  },
  gameOver() {
    [523, 440, 349, 262].forEach((f, i) => tone({ type: 'triangle', f0: f, f1: f * 0.97, dur: 0.35, vol: 0.3, at: 0.4 + i * 0.3 }));
  },
};
