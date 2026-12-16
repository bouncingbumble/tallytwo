/**
 * Drift's sound: one AudioContext, a generative ambient song ("Drift", in D) and card sounds
 * synthesized on the spot, tuned to whatever chord the song is on, so every play rings in key.
 * No audio files at all. WEB bucket.
 *
 * The song is sixteen bars at 74 bpm over two eight-bar sections, played for as long as the page
 * is open. A soft pad, a sub bass, a bell melody built from short motifs that repeat and vary, a
 * plucked arpeggio that comes and goes, and a little wind; everything runs into one generated
 * reverb and a dotted-eighth echo. Notes are scheduled a quarter second ahead on the audio clock.
 */
import type { AudioPort, Bus, PlayOpts } from "../audio/port";
import type { SfxEvent } from "../audio/sfxTable";

const BPM = 74;
const EIGHTH = 60 / BPM / 2;
const STEPS_PER_BAR = 8;
const LOOKAHEAD_S = 0.3;
const TICK_MS = 60;

/** MIDI note numbers. */
const midiHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

interface Chord {
  /** The bass note. */
  root: number;
  /** The pad's voicing, mid register. */
  pad: number[];
  /** Chord tones the bells and the card sounds lean on, any octave (pitch classes). */
  tones: number[];
}

// D major, leaning lydian: G and its #11 colour carry it.
const D = 62;
const CHORDS: Chord[] = [
  { root: 43, pad: [55, 59, 62, 66, 69], tones: [7, 11, 2, 6, 9] }, // Gmaj9
  { root: 38, pad: [54, 57, 62, 64, 69], tones: [2, 6, 9, 4] }, // Dadd9
  { root: 47, pad: [54, 57, 59, 62, 66], tones: [11, 2, 6, 9] }, // Bm7(11)
  { root: 45, pad: [52, 57, 59, 62, 64], tones: [9, 11, 2, 4] }, // Asus2(4)
  { root: 40, pad: [55, 59, 62, 64, 66], tones: [4, 7, 11, 2, 6] }, // Em9
  { root: 43, pad: [54, 57, 59, 62, 67], tones: [7, 11, 2, 6, 9] }, // Gmaj9
  { root: 42, pad: [54, 57, 61, 62, 66], tones: [6, 9, 1, 2] }, // Dmaj7/F#
  { root: 45, pad: [52, 57, 59, 61, 64], tones: [9, 11, 1, 4] }, // A6sus2
];
const BARS_PER_CHORD = 2;
const LOOP_BARS = CHORDS.length * BARS_PER_CHORD;

/** D major pentatonic, with the 7th (C#) and 4th (G) let in when a chord holds them. */
const PENTA = [0, 2, 4, 7, 9].map((d) => (d + 2) % 12); // D E F# A B as pitch classes

/** A small seeded random so the song's motifs are the same every visit. */
function rng(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A motif: 16 eighth slots over two bars, each a scale step offset or null (rest). */
type Motif = (number | null)[];

function makeMotif(r: () => number): Motif {
  const m: Motif = Array.from({ length: 16 }, () => null);
  // rhythm: a few strong landings and a pickup
  const hits = [0, 3, 4, 6, 8, 11, 12].filter((i) => i === 0 || r() < 0.62);
  let step = Math.floor(r() * 3);
  for (const i of hits) {
    m[i] = step;
    step += r() < 0.5 ? (r() < 0.5 ? 1 : -1) : r() < 0.5 ? 2 : -2;
    step = Math.max(-2, Math.min(5, step));
  }
  return m;
}

/** Variation: shift a couple of notes by a step, drop one. */
function vary(m: Motif, r: () => number): Motif {
  return m.map((n, i) => (n === null ? (i === 14 && r() < 0.4 ? 3 : null) : r() < 0.18 ? null : r() < 0.3 ? n + (r() < 0.5 ? 1 : -1) : n));
}

/** The pentatonic note `steps` scale steps above the chord's nearest pentatonic tone at or above `base`. */
function pentaNote(base: number, steps: number): number {
  // index of base in the pentatonic ladder
  const ladder: number[] = [];
  for (let o = 3; o <= 7; o++) for (const pc of [...PENTA].sort((a, b) => a - b)) ladder.push(o * 12 + pc);
  let i = ladder.findIndex((n) => n >= base);
  if (i < 0) i = ladder.length - 1;
  return ladder[Math.max(0, Math.min(ladder.length - 1, i + steps))];
}

export class DriftAudio implements AudioPort {
  #ctx: AudioContext | null = null;
  #master: GainNode | null = null;
  #music: GainNode | null = null;
  #sfx: GainNode | null = null;
  #reverb: ConvolverNode | null = null;
  #echo: DelayNode | null = null;
  #echoIn: GainNode | null = null;
  #noise: AudioBuffer | null = null;

  #musicOn = true;
  #sfxOn = true;
  #musicLevel = 0.8;
  #sfxLevel = 0.9;

  #timer: ReturnType<typeof setInterval> | null = null;
  #step = 0;
  #nextAt = 0;
  #motifs: Motif[] = [];
  #rand = rng(0x5eed);

  /** Create (or wake) the context. Call from a tap: iOS only starts audio inside a gesture. */
  init(): Promise<void> {
    try {
      if (!this.#ctx) this.#build();
      void this.#ctx?.resume().catch(() => {});
      if (this.#musicOn) this.#startSong();
    } catch (e) {
      console.warn(`audio: unavailable (${String(e)})`);
    }
    return Promise.resolve();
  }

  #build(): void {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx({ latencyHint: "interactive" });
    this.#ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 3;
    comp.attack.value = 0.01;
    comp.release.value = 0.3;
    comp.connect(ctx.destination);
    this.#master = ctx.createGain();
    this.#master.gain.value = 1.15;
    this.#master.connect(comp);

    this.#music = ctx.createGain();
    this.#music.gain.value = this.#musicOn ? this.#musicLevel : 0;
    this.#music.connect(this.#master);
    this.#sfx = ctx.createGain();
    this.#sfx.gain.value = this.#sfxOn ? this.#sfxLevel : 0;
    this.#sfx.connect(this.#master);

    // reverb: a generated stereo tail, darker as it decays
    const len = Math.floor(ctx.sampleRate * 5);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const k = 0.35 + 0.6 * t; // the tail gets duller
        lp = lp * k + (Math.random() * 2 - 1) * (1 - k);
        d[i] = lp * Math.pow(1 - t, 2.6) * 2.2;
      }
    }
    this.#reverb = ctx.createConvolver();
    this.#reverb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    this.#reverb.connect(wet).connect(this.#master);

    // echo: dotted eighth, filtered feedback, into the reverb
    this.#echoIn = ctx.createGain();
    this.#echoIn.gain.value = 0.32;
    this.#echo = ctx.createDelay(2);
    this.#echo.delayTime.value = EIGHTH * 1.5;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 2600;
    this.#echoIn.connect(this.#echo);
    this.#echo.connect(tone).connect(fb).connect(this.#echo);
    tone.connect(this.#music);
    tone.connect(this.#reverb);

    const n = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = n.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.#noise = n;

    // motifs for the song, fixed by the seed
    this.#motifs = [];
    for (let i = 0; i < 4; i++) this.#motifs.push(makeMotif(this.#rand));
  }

  /* ---------------- the song ---------------- */

  #startSong(): void {
    const ctx = this.#ctx;
    if (!ctx || this.#timer) return;
    this.#nextAt = ctx.currentTime + 0.15;
    this.#wind();
    this.#timer = setInterval(() => this.#schedule(), TICK_MS);
    this.#schedule();
  }

  #stopSong(): void {
    if (this.#timer) clearInterval(this.#timer);
    this.#timer = null;
    this.#windStop?.();
    this.#windStop = null;
  }

  #schedule(): void {
    const ctx = this.#ctx;
    if (!ctx || ctx.state !== "running") {
      if (ctx) this.#nextAt = ctx.currentTime + 0.1;
      return;
    }
    // a long sleep (a locked phone): don't flood notes to catch up
    if (this.#nextAt < ctx.currentTime - 0.5) this.#nextAt = ctx.currentTime + 0.05;
    while (this.#nextAt < ctx.currentTime + LOOKAHEAD_S) {
      this.#playStep(this.#step, this.#nextAt);
      this.#step++;
      this.#nextAt += EIGHTH;
    }
  }

  /** The chord at a step of the song. */
  #chordAt(step: number): Chord {
    const bar = Math.floor(step / STEPS_PER_BAR) % LOOP_BARS;
    return CHORDS[Math.floor(bar / BARS_PER_CHORD)];
  }

  /** The chord sounding right now (the card sounds tune to it). */
  get chord(): Chord {
    return this.#chordAt(Math.max(0, this.#step - 1));
  }

  #playStep(step: number, t: number): void {
    const barAbs = Math.floor(step / STEPS_PER_BAR);
    const inBar = step % STEPS_PER_BAR;
    const bar = barAbs % LOOP_BARS;
    const cycle = Math.floor(barAbs / LOOP_BARS);
    const chord = this.#chordAt(step);
    const chordStart = inBar === 0 && bar % BARS_PER_CHORD === 0;
    const chordLen = EIGHTH * STEPS_PER_BAR * BARS_PER_CHORD;

    if (chordStart) {
      this.#pad(chord.pad, t, chordLen);
      if (barAbs >= 2) this.#bass(chord.root, t, chordLen);
    }

    // the bells: from bar 4, phrases of two bars; every fourth phrase rests
    const phrase = Math.floor(barAbs / 2);
    if (barAbs >= 4 && phrase % 4 !== 3) {
      const slot = step % 16;
      const which = (phrase + cycle) % this.#motifs.length;
      let motif = this.#motifs[which];
      if (phrase % 2 === 1) motif = vary(motif, rng(phrase * 7919));
      const n = motif[slot];
      if (n !== null && n !== undefined) {
        const base = 72 + chord.tones[0] - (chord.tones[0] > 6 ? 12 : 0); // the chord's root, F#4..F#5
        const note = pentaNote(base, n);
        this.#bell(note, t, slot % 4 === 0 ? 0.11 : 0.075);
      }
    }

    // the arpeggio: second half of every cycle after the first
    if (cycle >= 1 && bar >= 8) {
      const arp = [0, 2, 1, 3, 2, 4, 1, 3];
      const v = chord.pad.slice().sort((a, b) => a - b);
      const note = v[arp[inBar] % v.length] + 12;
      this.#pluck(note, t, inBar % 2 === 0 ? 0.05 : 0.035);
    }

    // a soft low "heartbeat" on the downbeat of every bar in the second section
    if (inBar === 0 && bar >= 8 && cycle >= 1) this.#thump(t);
  }

  #voiceOut(): AudioNode {
    return this.#music!;
  }

  #pad(notes: number[], t: number, len: number): void {
    const ctx = this.#ctx!;
    const g = ctx.createGain();
    const peak = 0.05;
    const attack = 2.4;
    const release = 3.2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + len - 0.2);
    g.gain.linearRampToValueAtTime(0.0001, t + len + release);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.linearRampToValueAtTime(1300, t + len * 0.6);
    lp.frequency.linearRampToValueAtTime(700, t + len + release);
    lp.Q.value = 0.4;
    lp.connect(g);
    g.connect(this.#voiceOut());
    g.connect(this.#reverb!);
    const stop = t + len + release + 0.1;
    for (const m of notes) {
      for (const det of [-7, 6]) {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = midiHz(m);
        o.detune.value = det;
        const og = ctx.createGain();
        og.gain.value = 0.18;
        o.connect(og).connect(lp);
        o.start(t);
        o.stop(stop);
      }
      const s = ctx.createOscillator();
      s.type = "sine";
      s.frequency.value = midiHz(m - 12);
      const sg = ctx.createGain();
      sg.gain.value = 0.12;
      s.connect(sg).connect(lp);
      s.start(t);
      s.stop(stop);
    }
  }

  #bass(m: number, t: number, len: number): void {
    const ctx = this.#ctx!;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = midiHz(m);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.9);
    g.gain.setValueAtTime(0.16, t + len - 0.6);
    g.gain.linearRampToValueAtTime(0.0001, t + len + 0.4);
    o.connect(g).connect(this.#voiceOut());
    o.start(t);
    o.stop(t + len + 0.5);
  }

  /** A soft bell: sine partials, quick strike, long tail, into the echo and the reverb. */
  #bell(m: number, t: number, gain: number, out?: AudioNode, pan = 0): void {
    const ctx = this.#ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(gain * 0.35, t + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
    let tail: AudioNode = g;
    if (pan !== 0) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p);
      tail = p;
    }
    tail.connect(out ?? this.#voiceOut());
    tail.connect(this.#reverb!);
    if (!out) tail.connect(this.#echoIn!);
    const f = midiHz(m);
    const partials: [number, number, number][] = [
      [1, 1, 3.2],
      [2.0, 0.28, 1.4],
      [3.01, 0.1, 0.6],
      [4.2, 0.04, 0.25],
    ];
    for (const [ratio, amp, dur] of partials) {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = f * ratio;
      const pg = ctx.createGain();
      pg.gain.setValueAtTime(amp, t);
      pg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(pg).connect(g);
      o.start(t);
      o.stop(t + Math.max(dur, 3.2) + 0.05);
    }
  }

  #pluck(m: number, t: number, gain: number): void {
    const ctx = this.#ctx!;
    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.value = midiHz(m);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(2400, t);
    lp.frequency.exponentialRampToValueAtTime(500, t + 0.4);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    const p = ctx.createStereoPanner();
    p.pan.value = (m % 2 === 0 ? -1 : 1) * 0.25;
    o.connect(lp).connect(g).connect(p);
    p.connect(this.#voiceOut());
    p.connect(this.#reverb!);
    o.start(t);
    o.stop(t + 1);
  }

  #thump(t: number): void {
    const ctx = this.#ctx!;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.25);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g).connect(this.#voiceOut());
    o.start(t);
    o.stop(t + 0.55);
  }

  #windStop: (() => void) | null = null;

  /** Wind: looped noise through a slowly wandering band-pass. */
  #wind(): void {
    const ctx = this.#ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.#noise;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 520;
    bp.Q.value = 0.8;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.045;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 260;
    lfo.connect(lfoAmt).connect(bp.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.linearRampToValueAtTime(0.022, ctx.currentTime + 6);
    const lfo2 = ctx.createOscillator();
    lfo2.frequency.value = 0.07;
    const lfo2Amt = ctx.createGain();
    lfo2Amt.gain.value = 0.012;
    lfo2.connect(lfo2Amt).connect(g.gain);
    src.connect(bp).connect(g).connect(this.#voiceOut());
    src.start();
    lfo.start();
    lfo2.start();
    this.#windStop = () => {
      const now = ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(0.0001, now + 1);
      for (const n of [src, lfo, lfo2]) n.stop(now + 1.1);
    };
  }

  /* ---------------- card sounds ---------------- */

  /** A chord tone of the current chord in the given octave band. */
  #tone(lo: number, pick: number): number {
    const tones = this.chord.tones;
    const pc = tones[((pick % tones.length) + tones.length) % tones.length];
    let m = lo - (lo % 12) + pc;
    if (m < lo) m += 12;
    return m;
  }

  #noiseBurst(t: number, dur: number, freq: number, q: number, gain: number, pan = 0): void {
    const ctx = this.#ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.#noise;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(freq, t);
    bp.frequency.exponentialRampToValueAtTime(freq * 0.6, t + dur);
    bp.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.012, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    src.connect(bp).connect(g).connect(p).connect(this.#sfx!);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  #blip(m: number, t: number, gain: number, dur: number, pan = 0): void {
    const ctx = this.#ctx!;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = midiHz(m);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    o.connect(g).connect(p).connect(this.#sfx!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  play(event: SfxEvent, opts?: PlayOpts): void {
    const ctx = this.#ctx;
    if (!ctx || !this.#sfxOn || ctx.state !== "running") return;
    const t = ctx.currentTime + 0.005 + (opts?.delay ?? 0);
    const pan = opts?.pan ?? 0;
    const bellOut = this.#sfx!;
    switch (event) {
      case "select":
        this.#blip(this.#tone(84, Math.floor(Math.random() * 4)), t, 0.05, 0.12);
        this.#noiseBurst(t, 0.03, 4200, 2, 0.03);
        break;
      case "deselect":
        this.#blip(this.#tone(76, 0), t, 0.035, 0.1);
        break;
      case "reorder":
      case "deal":
        this.#noiseBurst(t, 0.07, 3200, 1.2, 0.05, (Math.random() - 0.5) * 0.6);
        break;
      case "shuffle":
        for (let i = 0; i < 5; i++) this.#noiseBurst(t + i * 0.05, 0.09, 2600 + i * 200, 1, 0.04);
        break;
      case "playSmall":
      case "playFive":
        this.#noiseBurst(t, 0.12, 1400, 0.8, 0.12, pan);
        this.#bell(this.#tone(74, Math.floor(Math.random() * 5)), t + 0.01, event === "playFive" ? 0.09 : 0.07, bellOut, pan);
        if (event === "playFive") this.#bell(this.#tone(81, 1), t + 0.09, 0.05, bellOut, pan);
        break;
      case "pass":
        this.#noiseBurst(t, 0.22, 900, 0.7, 0.05, pan);
        break;
      case "trickClear":
        this.#noiseBurst(t, 0.5, 1800, 0.5, 0.05);
        this.#bell(this.#tone(62, 0), t + 0.05, 0.06, bellOut);
        break;
      case "yourTurn":
        this.#bell(this.#tone(79, 0), t, 0.05, bellOut);
        this.#bell(this.#tone(79, 2), t + 0.16, 0.045, bellOut);
        break;
      case "lastCard":
        this.#bell(this.#tone(86, 1), t, 0.07, bellOut, pan);
        break;
      case "roundWin":
        for (let i = 0; i < 5; i++) this.#bell(this.#tone(74, i) + (i >= 3 ? 12 : 0), t + i * 0.11, 0.07, bellOut);
        break;
      case "tally":
        this.#blip(this.#tone(88, 0), t, 0.03, 0.15);
        break;
      case "finalRound":
        this.#bell(this.#tone(69, 0), t, 0.07, bellOut);
        this.#bell(this.#tone(81, 2), t + 0.2, 0.05, bellOut);
        break;
    }
  }

  /**
   * Your pass: one soft bass note on the root of the chord the song is on. The root sits in
   * E2..D#3 with its 2nd and 3rd harmonics on top, so a phone speaker, which cannot sound the
   * fundamental, still gives the pitch.
   */
  passBass(): void {
    const ctx = this.#ctx;
    if (!ctx || !this.#sfxOn || ctx.state !== "running") return;
    const t = ctx.currentTime + 0.01;
    const pc = this.chord.root % 12;
    const m = 40 + ((pc - 4 + 12) % 12); // E2 (40) .. D#3 (51)
    const f = midiHz(m);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(1400, t);
    lp.frequency.exponentialRampToValueAtTime(320, t + 1.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.2, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.075, t + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    lp.connect(g).connect(this.#sfx!);
    g.connect(this.#reverb!);
    for (const [ratio, amp] of [
      [1, 1],
      [2, 0.55],
      [3, 0.22],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = f * ratio;
      const og = ctx.createGain();
      og.gain.value = amp;
      o.connect(og).connect(lp);
      o.start(t);
      o.stop(t + 1.9);
    }
  }

  dealRoll(): void {
    this.play("shuffle");
    for (let i = 0; i < 4; i++) this.play("deal", { delay: 0.35 + i * 0.09 });
  }

  /** Drift plays one song whatever the table does; these are the saloon's cues. */
  setMusic(): void {}
  setTension(): void {}
  duck(): void {}

  setBus(bus: Bus, gain: number): void {
    if (bus === "music") this.#musicLevel = gain;
    else this.#sfxLevel = gain;
    this.#apply();
  }

  setMusicOn(on: boolean): void {
    this.#musicOn = on;
    this.#apply();
    if (on && this.#ctx) this.#startSong();
  }

  setSfxOn(on: boolean): void {
    this.#sfxOn = on;
    this.#apply();
  }

  #apply(): void {
    const ctx = this.#ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const [node, level] of [
      [this.#music, this.#musicOn ? this.#musicLevel : 0],
      [this.#sfx, this.#sfxOn ? this.#sfxLevel : 0],
    ] as const) {
      if (!node) continue;
      node.gain.cancelScheduledValues(now);
      node.gain.setValueAtTime(node.gain.value, now);
      node.gain.linearRampToValueAtTime(level, now + 0.6);
    }
    // the song stops after its fade so a muted phone isn't scheduling notes
    if (!this.#musicOn) setTimeout(() => !this.#musicOn && this.#stopSong(), 800);
  }

  suspend(): void {
    void this.#ctx?.suspend().catch(() => {});
  }

  resume(): void {
    const ctx = this.#ctx;
    if (ctx && ctx.state !== "running") void ctx.resume().catch(() => {});
  }
}

/** The tonic, for anything that wants a reference pitch. */
export const DRIFT_KEY = D;
