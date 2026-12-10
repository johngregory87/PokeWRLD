import type { Biome } from './world';

export type MusicScene = Biome | 'town' | 'city' | 'centre' | 'shop' | 'house' | 'inn' | 'casino' | 'travel' | 'trade' | 'church' | 'gym' | 'cave' | 'ruins' | 'lighthouse' | 'tent' | 'lab' | 'battle';
export type SoundEffect = 'step' | 'splash' | 'door' | 'menu' | 'encounter' | 'reveal' | 'shiny' | 'attack' | 'ball' | 'catch' | 'run' | 'heal' | 'buy' | 'trade' | 'evolve' | 'fish';
export type AmbientWeather = 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'fog' | 'sandstorm';

type Lead = 'pluck' | 'bell' | 'flute' | 'marimba' | 'chip' | 'saw' | 'kalimba';
type Pad = 'warm' | 'airy' | 'dark' | 'organ' | 'none';
type Bass = 'round' | 'pluck' | 'driving' | 'none';
type Drums = 'none' | 'shaker' | 'soft' | 'tribal' | 'pop' | 'battle';

interface MusicProfile {
  root: number;
  scale: readonly number[];
  bpm: number;
  /** Chord roots as scale degrees, one per bar. */
  progression: readonly number[];
  lead: Lead;
  pad: Pad;
  bass: Bass;
  drums: Drums;
  arp: boolean;
  density: number;
  brightness: number;
  swing: number;
  reverb: number;
}

const major = [0, 2, 4, 5, 7, 9, 11];
const minor = [0, 2, 3, 5, 7, 8, 10];
const dorian = [0, 2, 3, 5, 7, 9, 10];
const lydian = [0, 2, 4, 6, 7, 9, 11];
const mixolydian = [0, 2, 4, 5, 7, 9, 10];
const phrygianDominant = [0, 1, 4, 5, 7, 8, 10];
const harmonicMinor = [0, 2, 3, 5, 7, 8, 11];

const profiles: Record<MusicScene, MusicProfile> = {
  grassland: { root: 60, scale: major, bpm: 104, progression: [0, 4, 5, 3], lead: 'pluck', pad: 'warm', bass: 'round', drums: 'soft', arp: false, density: 0.7, brightness: 2600, swing: 0.08, reverb: 0.28 },
  meadow: { root: 62, scale: lydian, bpm: 90, progression: [0, 1, 0, 4], lead: 'flute', pad: 'airy', bass: 'round', drums: 'shaker', arp: true, density: 0.62, brightness: 3200, swing: 0.1, reverb: 0.34 },
  forest: { root: 57, scale: dorian, bpm: 78, progression: [0, 3, 0, 6], lead: 'kalimba', pad: 'airy', bass: 'round', drums: 'shaker', arp: true, density: 0.55, brightness: 2000, swing: 0.12, reverb: 0.42 },
  jungle: { root: 62, scale: dorian, bpm: 122, progression: [0, 6, 3, 4], lead: 'marimba', pad: 'warm', bass: 'pluck', drums: 'tribal', arp: false, density: 0.78, brightness: 2400, swing: 0.16, reverb: 0.25 },
  mountain: { root: 57, scale: minor, bpm: 70, progression: [0, 5, 2, 6], lead: 'flute', pad: 'dark', bass: 'round', drums: 'none', arp: true, density: 0.5, brightness: 2400, swing: 0, reverb: 0.55 },
  desert: { root: 62, scale: phrygianDominant, bpm: 96, progression: [0, 1, 0, 6], lead: 'pluck', pad: 'dark', bass: 'round', drums: 'tribal', arp: false, density: 0.64, brightness: 2200, swing: 0.14, reverb: 0.35 },
  swamp: { root: 56, scale: harmonicMinor, bpm: 66, progression: [0, 5, 3, 4], lead: 'bell', pad: 'dark', bass: 'round', drums: 'none', arp: false, density: 0.5, brightness: 1500, swing: 0.06, reverb: 0.5 },
  tundra: { root: 61, scale: lydian, bpm: 72, progression: [0, 1, 4, 3], lead: 'bell', pad: 'airy', bass: 'none', drums: 'none', arp: true, density: 0.52, brightness: 3600, swing: 0, reverb: 0.6 },
  savanna: { root: 55, scale: mixolydian, bpm: 112, progression: [0, 6, 3, 0], lead: 'marimba', pad: 'warm', bass: 'pluck', drums: 'tribal', arp: false, density: 0.72, brightness: 2600, swing: 0.18, reverb: 0.25 },
  river: { root: 64, scale: major, bpm: 100, progression: [0, 3, 4, 3], lead: 'kalimba', pad: 'airy', bass: 'round', drums: 'shaker', arp: true, density: 0.66, brightness: 3000, swing: 0.1, reverb: 0.4 },
  coast: { root: 64, scale: major, bpm: 89, progression: [0, 3, 0, 4], lead: 'flute', pad: 'warm', bass: 'pluck', drums: 'soft', arp: false, density: 0.64, brightness: 2900, swing: 0.2, reverb: 0.36 },
  ocean: { root: 53, scale: minor, bpm: 62, progression: [0, 5, 3, 4], lead: 'bell', pad: 'airy', bass: 'round', drums: 'none', arp: true, density: 0.46, brightness: 2200, swing: 0, reverb: 0.6 },
  town: { root: 60, scale: major, bpm: 98, progression: [0, 5, 3, 4], lead: 'chip', pad: 'warm', bass: 'pluck', drums: 'soft', arp: false, density: 0.74, brightness: 2600, swing: 0.12, reverb: 0.3 },
  city: { root: 65, scale: major, bpm: 118, progression: [0, 4, 5, 3], lead: 'chip', pad: 'warm', bass: 'driving', drums: 'pop', arp: true, density: 0.76, brightness: 3000, swing: 0.04, reverb: 0.26 },
  centre: { root: 60, scale: major, bpm: 82, progression: [0, 3, 0, 4], lead: 'bell', pad: 'organ', bass: 'round', drums: 'none', arp: false, density: 0.58, brightness: 3000, swing: 0.06, reverb: 0.45 },
  shop: { root: 67, scale: major, bpm: 111, progression: [0, 1, 4, 0], lead: 'marimba', pad: 'warm', bass: 'pluck', drums: 'soft', arp: false, density: 0.74, brightness: 2800, swing: 0.2, reverb: 0.28 },
  house: { root: 57, scale: major, bpm: 76, progression: [0, 3, 4, 0], lead: 'kalimba', pad: 'organ', bass: 'round', drums: 'none', arp: false, density: 0.55, brightness: 2400, swing: 0.1, reverb: 0.4 },
  lab: { root: 62, scale: major, bpm: 92, progression: [0, 3, 4, 0], lead: 'kalimba', pad: 'organ', bass: 'round', drums: 'none', arp: false, density: 0.55, brightness: 2400, swing: 0.1, reverb: 0.4 },
  inn: { root: 55, scale: major, bpm: 84, progression: [0, 3, 1, 4], lead: 'kalimba', pad: 'organ', bass: 'round', drums: 'shaker', arp: false, density: 0.56, brightness: 2600, swing: 0.22, reverb: 0.42 },
  casino: { root: 58, scale: dorian, bpm: 126, progression: [1, 4, 0, 5], lead: 'pluck', pad: 'organ', bass: 'pluck', drums: 'pop', arp: false, density: 0.78, brightness: 3200, swing: 0.32, reverb: 0.3 },
  travel: { root: 62, scale: major, bpm: 112, progression: [0, 5, 3, 4], lead: 'pluck', pad: 'organ', bass: 'round', drums: 'shaker', arp: true, density: 0.62, brightness: 3600, swing: 0.08, reverb: 0.34 },
  trade: { root: 57, scale: mixolydian, bpm: 104, progression: [0, 6, 3, 0], lead: 'kalimba', pad: 'organ', bass: 'pluck', drums: 'pop', arp: true, density: 0.6, brightness: 3000, swing: 0.15, reverb: 0.3 },
  cave: { root: 45, scale: dorian, bpm: 70, progression: [0, 0, 3, 4], lead: 'kalimba', pad: 'warm', bass: 'round', drums: 'none', arp: false, density: 0.28, brightness: 1300, swing: 0, reverb: 0.85 },
  ruins: { root: 50, scale: dorian, bpm: 76, progression: [0, 5, 0, 4], lead: 'kalimba', pad: 'organ', bass: 'round', drums: 'none', arp: true, density: 0.35, brightness: 1700, swing: 0, reverb: 0.8 },
  lighthouse: { root: 55, scale: major, bpm: 90, progression: [0, 3, 4, 0], lead: 'flute', pad: 'warm', bass: 'round', drums: 'shaker', arp: false, density: 0.45, brightness: 2400, swing: 0.15, reverb: 0.55 },
  gym: { root: 57, scale: dorian, bpm: 132, progression: [0, 5, 3, 4], lead: 'pluck', pad: 'warm', bass: 'pluck', drums: 'pop', arp: true, density: 0.7, brightness: 3000, swing: 0, reverb: 0.3 },
  church: { root: 55, scale: major, bpm: 60, progression: [0, 5, 3, 4], lead: 'kalimba', pad: 'organ', bass: 'round', drums: 'none', arp: false, density: 0.32, brightness: 1900, swing: 0, reverb: 0.75 },
  tent: { root: 53, scale: major, bpm: 72, progression: [0, 3, 5, 4], lead: 'kalimba', pad: 'organ', bass: 'round', drums: 'shaker', arp: false, density: 0.42, brightness: 2200, swing: 0.18, reverb: 0.5 },
  battle: { root: 52, scale: minor, bpm: 150, progression: [0, 5, 6, 4], lead: 'saw', pad: 'dark', bass: 'driving', drums: 'battle', arp: true, density: 0.84, brightness: 2800, swing: 0, reverb: 0.2 },
};

export function musicProfile(scene: MusicScene): Readonly<MusicProfile> { return profiles[scene]; }

const RHYTHMS = [
  [1, 0, 1, 0, 1, 1, 0, 1], [1, 0, 0, 1, 1, 0, 1, 0], [1, 1, 0, 1, 0, 1, 1, 0],
  [1, 0, 1, 1, 0, 0, 1, 0], [1, 0, 0, 0, 1, 0, 1, 1], [1, 0, 1, 0, 1, 0, 1, 0], [1, 1, 1, 0, 1, 0, 0, 0],
];

/**
 * Compose a 16-step (two-bar) melody over two chords. Strong beats land on chord tones,
 * other notes move mostly stepwise, and the second bar answers the first.
 */
export function composePhrase(scene: MusicScene, random: () => number = Math.random, chords: readonly number[] = [0, 0]): Array<number | null> {
  const profile = profiles[scene];
  const length = profile.scale.length;
  const top = length * 2 - 1;
  const notes: Array<number | null> = [];
  const pitch = (index: number) => profile.root + profile.scale[index % length] + 12 * Math.floor(index / length);
  const rhythmA = RHYTHMS[Math.floor(random() * RHYTHMS.length)];
  const rhythmB = random() < 0.55 ? rhythmA : RHYTHMS[Math.floor(random() * RHYTHMS.length)];
  let index = Math.min(top, length + (chords[0] % length) + (random() < 0.5 ? 0 : 2));
  for (let step = 0; step < 16; step++) {
    const bar = step >> 3;
    const beat = step & 7;
    const chord = chords[bar] ?? chords[0];
    const onset = (bar === 0 ? rhythmA : rhythmB)[beat] === 1 && (beat === 0 || random() < 0.4 + profile.density * 0.6);
    if (!onset || (step === 15 && random() < 0.6)) { notes.push(null); continue; }
    const tones = [chord, chord + 2, chord + 4].flatMap((degree) => [degree % length, degree % length + length]).filter((i) => i <= top);
    if (beat % 4 === 0) {
      // Snap to the nearest chord tone on strong beats.
      index = tones.reduce((best, t) => Math.abs(t - index) < Math.abs(best - index) ? t : best, tones[0]);
    } else {
      const leap = random() < 0.18;
      const move = leap ? (random() < 0.5 ? -3 : 3) : (random() < 0.5 ? -1 : 1) * (random() < 0.8 ? 1 : 2);
      index = Math.max(0, Math.min(top, index + move));
      if (index < length - 1 && random() < 0.6) index += 2;
    }
    notes.push(pitch(index));
  }
  if (!notes.some((note) => note !== null)) notes[0] = pitch(length + (chords[0] % length));
  return notes;
}

function frequency(midi: number): number { return 440 * 2 ** ((midi - 69) / 12); }

export class GameAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private musicFade: GainNode | null = null;
  private effectsBus: GainNode | null = null;
  private ambientBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private scene: MusicScene = 'grassland';
  private musicEnabled = true;
  private effectsEnabled = true;
  private volume = 0.55;
  private nextStep = 0;
  private step = 0;
  private phraseCount = 0;
  private phrase: Array<number | null> = [];
  private lastPhrase: Array<number | null> = [];
  private lastFootstep = 0;
  private night = 0;
  private rain: { source: AudioBufferSourceNode; hiss: GainNode; wind: GainNode; windFilter: BiquadFilterNode } | null = null;
  private weather: AmbientWeather = 'clear';
  private weatherStrength = 0;

  async unlock(): Promise<void> {
    if (!this.musicEnabled && !this.effectsEnabled) return;
    if (!this.context) {
      if (!window.AudioContext) return;
      const context = new AudioContext();
      this.context = context;
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.ratio.value = 3;
      this.master = context.createGain();
      this.musicBus = context.createGain();
      this.musicFade = context.createGain();
      this.effectsBus = context.createGain();
      this.ambientBus = context.createGain();
      this.reverbSend = context.createGain();
      const reverb = context.createConvolver();
      reverb.buffer = this.impulse(2.6);
      this.musicFade.connect(this.musicBus);
      this.reverbSend.connect(reverb).connect(this.musicBus);
      this.musicBus.connect(this.master);
      this.effectsBus.connect(this.master);
      this.ambientBus.connect(this.master);
      this.master.connect(compressor).connect(context.destination);
      this.applyLevels();
      this.nextStep = context.currentTime + 0.06;
    }
    try { await this.context.resume(); } catch { /* browser may wait for another gesture */ }
  }

  /** A soft, decaying stereo noise tail, generated in code, for the reverb. */
  private impulse(seconds: number): AudioBuffer {
    const context = this.context!;
    const length = Math.floor(context.sampleRate * seconds);
    const buffer = context.createBuffer(2, length, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3.2);
    }
    return buffer;
  }

  setOptions(music: boolean, effects: boolean, volume: number): void {
    const wasMusicEnabled = this.musicEnabled;
    this.musicEnabled = music;
    this.effectsEnabled = effects;
    this.volume = Math.max(0, Math.min(1, volume));
    if (!wasMusicEnabled && music && this.context) this.nextStep = this.context.currentTime + 0.06;
    this.applyLevels();
  }

  private applyLevels(): void {
    if (!this.context || !this.master || !this.musicBus || !this.effectsBus || !this.ambientBus || !this.reverbSend) return;
    const now = this.context.currentTime;
    this.master.gain.setTargetAtTime(this.volume, now, 0.04);
    this.musicBus.gain.setTargetAtTime(this.musicEnabled ? 0.62 : 0, now, 0.07);
    this.effectsBus.gain.setTargetAtTime(this.effectsEnabled ? 0.82 : 0, now, 0.04);
    this.ambientBus.gain.setTargetAtTime(this.effectsEnabled ? 0.7 : 0, now, 0.3);
    this.reverbSend.gain.setTargetAtTime(profiles[this.scene].reverb, now, 0.3);
  }

  setScene(scene: MusicScene): void {
    if (scene === this.scene) return;
    this.scene = scene;
    this.step = 0;
    this.phraseCount = 0;
    this.phrase = [];
    this.lastPhrase = [];
    if (this.context && this.musicFade) {
      const now = this.context.currentTime;
      this.musicFade.gain.cancelScheduledValues(now);
      this.musicFade.gain.setValueAtTime(0.0001, now);
      this.musicFade.gain.exponentialRampToValueAtTime(1, now + 1.2);
      this.nextStep = now + 0.12;
      this.reverbSend?.gain.setTargetAtTime(profiles[scene].reverb, now, 0.3);
    }
  }

  /** 0 by day → 1 at night: music becomes mellower and quieter. */
  setNight(night: number): void { this.night = Math.max(0, Math.min(1, night)); }

  update(): void {
    const context = this.context;
    if (!context || context.state !== 'running') return;
    this.updateAmbience();
    if (!this.musicEnabled || this.volume === 0) return;
    if (this.nextStep < context.currentTime - 0.2) this.nextStep = context.currentTime + 0.02;
    let scheduled = 0;
    while (this.nextStep < context.currentTime + 0.25 && scheduled++ < 4) {
      this.scheduleStep(this.nextStep);
      this.nextStep += 30 / profiles[this.scene].bpm;
    }
  }

  private chordAt(step: number): number {
    const profile = profiles[this.scene];
    return profile.progression[Math.floor(step / 8) % profile.progression.length];
  }

  private chordNotes(degree: number, base: number, count = 3): number[] {
    const profile = profiles[this.scene];
    const length = profile.scale.length;
    return Array.from({ length: count }, (_, i) => {
      const index = degree + i * 2;
      return base + profile.scale[index % length] + 12 * Math.floor(index / length);
    });
  }

  private scheduleStep(at: number): void {
    const profile = profiles[this.scene];
    const stepDuration = 30 / profile.bpm;
    const index = this.step % 16;
    const bar = Math.floor(this.step / 8);
    const chord = this.chordAt(this.step);
    const bus = this.musicFade!;
    const swung = at + (this.step % 2 === 1 ? stepDuration * profile.swing : 0);
    const calm = 1 - this.night * 0.35;
    const cycle = this.phraseCount % 8;
    const breakdown = cycle === 6 || cycle === 7;

    if (index === 0) {
      const chords = [chord, this.chordAt(this.step + 8)];
      // Call and response: odd phrases answer the previous one with a new ending.
      if (this.phraseCount % 2 === 1 && this.lastPhrase.length === 16) {
        const answer = composePhrase(this.scene, Math.random, chords);
        this.phrase = [...this.lastPhrase.slice(0, 10), ...answer.slice(10)];
      } else this.phrase = composePhrase(this.scene, Math.random, chords);
      if (this.phrase.join(',') === this.lastPhrase.join(',')) {
        const i = this.phrase.findIndex((note) => note !== null);
        if (i >= 0) this.phrase[i] = this.phrase[i]! + 12;
      }
      this.lastPhrase = this.phrase;
      this.phraseCount++;
    }

    // Pad: a held chord at the start of each bar.
    if (this.step % 8 === 0 && profile.pad !== 'none') {
      const notes = this.chordNotes(chord, profile.root - 12, bar % 2 ? 4 : 3);
      for (const [i, midi] of notes.entries()) this.padVoice(frequency(midi), at, stepDuration * 8.2, profile.pad, (i - 1) * 0.3, calm);
    }

    // Bass line.
    const bassRoot = this.chordNotes(chord, profile.root - 24, 1)[0];
    const fifth = this.chordNotes(chord + 4, profile.root - 24, 1)[0];
    const beat = this.step % 8;
    if (profile.bass === 'round' && (beat === 0 || beat === 4 || (beat === 6 && Math.random() < 0.4))) this.bassVoice(frequency(beat === 4 ? fifth : bassRoot), at, stepDuration * (beat === 0 ? 3.6 : 1.8), 0.16, 'sine');
    if (profile.bass === 'pluck' && [0, 3, 4, 6].includes(beat)) this.bassVoice(frequency(beat === 4 ? fifth : beat === 6 ? bassRoot + 12 : bassRoot), swung, stepDuration * 0.9, 0.14, 'triangle');
    if (profile.bass === 'driving') this.bassVoice(frequency(beat === 7 ? fifth : beat === 4 ? bassRoot + 12 : bassRoot), at, stepDuration * 0.8, 0.12, 'sawtooth');

    // Arpeggio in sixteenths.
    if (profile.arp && (breakdown || this.scene === 'battle' || this.step % 2 === 0)) {
      const tones = this.chordNotes(chord, profile.root, 4);
      for (let half = 0; half < 2; half++) {
        const n = (this.step * 2 + half) % 8;
        const midi = tones[n < 4 ? n : 7 - n] + 12;
        this.arpVoice(frequency(midi), at + half * stepDuration / 2, stepDuration * 0.45, profile.brightness * calm, (n % 2 ? 0.35 : -0.35));
      }
    }

    // Lead melody.
    const note = breakdown ? null : this.phrase[index];
    if (note !== null && note !== undefined) {
      const nextRest = this.phrase[index + 1] === null;
      const length = stepDuration * (nextRest ? 1.7 : 0.95);
      this.leadVoice(frequency(note), swung, length, profile.lead, profile.brightness * calm);
    }

    this.drums(profile.drums, beat, at, swung, stepDuration, (breakdown ? 0.45 : 1) * (1 - this.night * 0.55));
    this.step++;
  }

  private voice(type: OscillatorType, hz: number, at: number, detune = 0): OscillatorNode {
    const oscillator = this.context!.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(30, hz), at);
    oscillator.detune.value = detune;
    return oscillator;
  }

  private envelope(at: number, attack: number, peak: number, length: number, release = 0.08): GainNode {
    const gain = this.context!.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(attack + 0.01, length) + release);
    return gain;
  }

  /** Pan and send a voice to the music bus and reverb; returns the nodes to release later. */
  private route(node: AudioNode, pan: number, wet: number): AudioNode[] {
    const context = this.context!;
    const panner = context.createStereoPanner();
    panner.pan.value = pan;
    node.connect(panner).connect(this.musicFade!);
    if (wet <= 0) return [panner];
    const send = context.createGain();
    send.gain.value = wet;
    panner.connect(send).connect(this.reverbSend!);
    return [panner, send];
  }

  private cleanup(oscillators: OscillatorNode[], nodes: AudioNode[]): void {
    oscillators[0].onended = () => { oscillators.forEach((o) => o.disconnect()); nodes.forEach((n) => n.disconnect()); };
  }

  private leadVoice(hz: number, at: number, length: number, lead: Lead, brightness: number): void {
    const context = this.context!;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    const oscillators: OscillatorNode[] = [];
    const extra: AudioNode[] = [];
    let env: GainNode;
    if (lead === 'bell' || lead === 'kalimba') {
      // Two-operator FM for glassy bells and kalimba tines.
      const carrier = this.voice('sine', hz, at);
      const modulator = this.voice('sine', hz * (lead === 'bell' ? 3.5 : 5.0), at);
      const depth = context.createGain();
      depth.gain.setValueAtTime(hz * (lead === 'bell' ? 1.6 : 0.9), at);
      depth.gain.exponentialRampToValueAtTime(1, at + length + 0.4);
      modulator.connect(depth).connect(carrier.frequency);
      env = this.envelope(at, 0.005, lead === 'bell' ? 0.075 : 0.09, length * 0.3, lead === 'bell' ? 1.1 : 0.45);
      filter.frequency.value = brightness * 1.6;
      carrier.connect(filter);
      oscillators.push(carrier, modulator);
      extra.push(depth);
    } else if (lead === 'marimba') {
      const body = this.voice('sine', hz, at);
      const overtone = this.voice('sine', hz * 4, at);
      const overtoneGain = context.createGain();
      overtoneGain.gain.setValueAtTime(0.5, at);
      overtoneGain.gain.exponentialRampToValueAtTime(0.001, at + 0.06);
      overtone.connect(overtoneGain).connect(filter);
      body.connect(filter);
      env = this.envelope(at, 0.004, 0.11, 0.05, 0.35);
      filter.frequency.value = brightness * 1.4;
      oscillators.push(body, overtone);
      extra.push(overtoneGain);
    } else if (lead === 'flute') {
      const tone = this.voice('sine', hz, at);
      const air = this.voice('triangle', hz * 2, at, 4);
      const vibrato = this.voice('sine', 5.2, at);
      const vibratoDepth = context.createGain();
      vibratoDepth.gain.setValueAtTime(0, at);
      vibratoDepth.gain.linearRampToValueAtTime(hz * 0.012, at + 0.25);
      vibrato.connect(vibratoDepth).connect(tone.frequency);
      const airGain = context.createGain();
      airGain.gain.value = 0.18;
      air.connect(airGain).connect(filter);
      tone.connect(filter);
      env = this.envelope(at, 0.07, 0.085, length, 0.18);
      filter.frequency.value = brightness;
      oscillators.push(tone, air, vibrato);
      extra.push(airGain, vibratoDepth);
    } else {
      // Plucked, chiptune or saw leads: two detuned oscillators with a filter sweep.
      const type: OscillatorType = lead === 'saw' ? 'sawtooth' : lead === 'chip' ? 'square' : 'triangle';
      const a = this.voice(type, hz, at, -6);
      const b = this.voice(lead === 'pluck' ? 'square' : type, hz, at, 7);
      const mix = context.createGain();
      mix.gain.value = lead === 'pluck' ? 0.5 : 0.6;
      a.connect(filter); b.connect(mix).connect(filter);
      filter.frequency.setValueAtTime(brightness * (lead === 'pluck' ? 2.2 : 1.6), at);
      filter.frequency.exponentialRampToValueAtTime(Math.max(300, brightness * 0.45), at + length);
      filter.Q.value = lead === 'saw' ? 4 : 1.5;
      env = this.envelope(at, 0.006, lead === 'chip' ? 0.05 : lead === 'saw' ? 0.06 : 0.085, length, lead === 'pluck' ? 0.2 : 0.06);
      oscillators.push(a, b);
      extra.push(mix);
    }
    filter.connect(env);
    this.cleanup(oscillators, [filter, env, ...extra, ...this.route(env, 0.08, 0.6)]);
    for (const o of oscillators) { o.start(at); o.stop(at + length + 1.4); }
  }

  private padVoice(hz: number, at: number, length: number, pad: Pad, pan: number, calm: number): void {
    const context = this.context!;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = (pad === 'dark' ? 700 : pad === 'airy' ? 2200 : 1300) * calm;
    const oscillators = pad === 'organ'
      ? [this.voice('sine', hz, at), this.voice('sine', hz * 2, at), this.voice('sine', hz * 3, at, 2)]
      : [this.voice(pad === 'airy' ? 'triangle' : 'sawtooth', hz, at, -9), this.voice(pad === 'airy' ? 'triangle' : 'sawtooth', hz, at, 9), this.voice('sine', hz / 2, at)];
    const env = this.envelope(at, pad === 'organ' ? 0.05 : 0.5, pad === 'organ' ? 0.018 : 0.024, length * 0.9, 0.6);
    for (const o of oscillators) o.connect(filter);
    filter.connect(env);
    this.cleanup(oscillators, [filter, env, ...this.route(env, pan, 0.9)]);
    for (const o of oscillators) { o.start(at); o.stop(at + length + 0.8); }
  }

  private bassVoice(hz: number, at: number, length: number, loudness: number, type: OscillatorType): void {
    const context = this.context!;
    const body = this.voice(type, hz, at);
    const sub = this.voice('sine', hz, at);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(type === 'sawtooth' ? 900 : 600, at);
    filter.frequency.exponentialRampToValueAtTime(220, at + length);
    const env = this.envelope(at, 0.01, loudness, length, 0.08);
    body.connect(filter); sub.connect(filter);
    filter.connect(env);
    this.cleanup([body, sub], [filter, env, ...this.route(env, 0, 0.05)]);
    for (const o of [body, sub]) { o.start(at); o.stop(at + length + 0.2); }
  }

  private arpVoice(hz: number, at: number, length: number, brightness: number, pan: number): void {
    const context = this.context!;
    const osc = this.voice('triangle', hz, at);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = brightness * 1.2;
    const env = this.envelope(at, 0.004, 0.032, length * 0.5, 0.12);
    osc.connect(filter).connect(env);
    this.cleanup([osc], [filter, env, ...this.route(env, pan, 0.7)]);
    osc.start(at); osc.stop(at + length + 0.3);
  }

  private drums(style: Drums, beat: number, at: number, swung: number, stepDuration: number, level: number): void {
    if (style === 'none' || level <= 0.01) return;
    const kick = (t: number, v = 1) => this.kick(t, 0.32 * v * level);
    const snare = (t: number, v = 1) => { this.noise(t, 0.16, 0.12 * v * level, 4200, this.musicFade!, 'bandpass', 1800); this.drumTone(190, 120, t, 0.09, 0.08 * v * level); };
    const hat = (t: number, v = 1) => this.noise(t, 0.04, 0.05 * v * level, 7000, this.musicFade!, 'highpass');
    const shaker = (t: number, v = 1) => this.noise(t, 0.07, 0.035 * v * level, 5500, this.musicFade!, 'bandpass', 6500);
    const tom = (t: number, hz: number, v = 1) => this.drumTone(hz, hz * 0.6, t, 0.22, 0.16 * v * level);
    if (style === 'shaker') { shaker(swung, beat % 2 ? 0.6 : 1); if (beat === 0) kick(at, 0.45); }
    else if (style === 'soft') {
      if (beat === 0 || beat === 5) kick(at, 0.7);
      if (beat === 2 || beat === 6) this.noise(at, 0.09, 0.05 * level, 3000, this.musicFade!, 'bandpass', 2400);
      hat(swung, beat % 2 ? 0.5 : 0.8);
    } else if (style === 'tribal') {
      if (beat === 0 || beat === 3 || beat === 6) tom(at, beat === 0 ? 110 : 150, beat === 0 ? 1 : 0.7);
      if (beat === 4) tom(at, 210, 0.6);
      shaker(swung, beat % 2 ? 0.5 : 0.9);
    } else if (style === 'pop') {
      if (beat === 0 || beat === 3 || beat === 4) kick(at);
      if (beat === 2 || beat === 6) snare(at);
      hat(swung); hat(swung + stepDuration / 2, 0.45);
    } else if (style === 'battle') {
      if (beat % 2 === 0 || beat === 7) kick(at, beat % 4 === 0 ? 1 : 0.75);
      if (beat === 2 || beat === 6) snare(at);
      hat(at, 0.8); hat(at + stepDuration / 2, 0.5);
      if (beat === 7 && Math.random() < 0.4) { tom(at, 160, 0.7); tom(at + stepDuration / 2, 120, 0.7); }
    }
  }

  private kick(at: number, loudness: number): void {
    this.drumTone(140, 42, at, 0.3, loudness);
  }

  private drumTone(startHz: number, endHz: number, at: number, length: number, loudness: number): void {
    const context = this.context!;
    const osc = this.voice('sine', startHz, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endHz), at + length * 0.6);
    const env = this.envelope(at, 0.003, loudness, length * 0.4, length * 0.6);
    osc.connect(env);
    this.cleanup([osc], [env, ...this.route(env, 0, 0.08)]);
    osc.start(at); osc.stop(at + length + 0.1);
  }

  private tone(hz: number, at: number, length: number, voice: OscillatorType, loudness: number, cutoff: number, bus: AudioNode, endHz = hz): void {
    const context = this.context;
    if (!context) return;
    const oscillator = context.createOscillator();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    oscillator.type = voice;
    oscillator.frequency.setValueAtTime(Math.max(35, hz), at);
    if (endHz !== hz) oscillator.frequency.exponentialRampToValueAtTime(Math.max(35, endHz), at + length);
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, loudness), at + Math.min(0.025, length / 4));
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + length);
    oscillator.connect(filter).connect(envelope).connect(bus);
    oscillator.start(at);
    oscillator.stop(at + length + 0.01);
    oscillator.onended = () => { oscillator.disconnect(); filter.disconnect(); envelope.disconnect(); };
  }

  private getNoise(): AudioBuffer {
    const context = this.context!;
    if (!this.noiseBuffer) {
      const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * 2), context.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buffer;
    }
    return this.noiseBuffer;
  }

  private noise(at: number, length: number, loudness: number, cutoff: number, bus: AudioNode, type: BiquadFilterType = 'lowpass', centre?: number): void {
    const context = this.context;
    if (!context) return;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    source.buffer = this.getNoise();
    filter.type = type;
    filter.frequency.value = centre ?? cutoff;
    if (type === 'bandpass') filter.Q.value = 1.2;
    envelope.gain.setValueAtTime(Math.max(0.0002, loudness), at);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter).connect(envelope).connect(bus);
    source.start(at, Math.random() * 1.2);
    source.stop(at + length);
    source.onended = () => { source.disconnect(); filter.disconnect(); envelope.disconnect(); };
  }

  // ───────── Weather ambience ─────────

  setWeather(weather: AmbientWeather, strength: number): void {
    this.weather = weather;
    this.weatherStrength = Math.max(0, Math.min(1, strength));
  }

  private updateAmbience(): void {
    const context = this.context!;
    if (!this.rain) {
      const source = context.createBufferSource();
      source.buffer = this.getNoise();
      source.loop = true;
      const hissFilter = context.createBiquadFilter();
      hissFilter.type = 'bandpass'; hissFilter.frequency.value = 3200; hissFilter.Q.value = 0.5;
      const hiss = context.createGain(); hiss.gain.value = 0;
      const windFilter = context.createBiquadFilter();
      windFilter.type = 'lowpass'; windFilter.frequency.value = 420; windFilter.Q.value = 3;
      const wind = context.createGain(); wind.gain.value = 0;
      source.connect(hissFilter).connect(hiss).connect(this.ambientBus!);
      source.connect(windFilter).connect(wind).connect(this.ambientBus!);
      source.start();
      this.rain = { source, hiss, wind, windFilter };
    }
    const now = context.currentTime;
    const w = this.weatherStrength;
    const rain = this.weather === 'rain' ? 0.06 : this.weather === 'storm' ? 0.1 : 0;
    const wind = this.weather === 'storm' ? 0.12 : this.weather === 'snow' ? 0.07 : this.weather === 'sandstorm' ? 0.14 : this.weather === 'cloudy' ? 0.015 : 0;
    this.rain.hiss.gain.setTargetAtTime(rain * w, now, 0.8);
    this.rain.wind.gain.setTargetAtTime(wind * w * (0.7 + 0.3 * Math.sin(now * 0.4)), now, 0.6);
    this.rain.windFilter.frequency.setTargetAtTime(300 + 220 * Math.sin(now * 0.23) + (this.weather === 'sandstorm' ? 300 : 0), now, 0.5);
  }

  /** Rolling thunder after a lightning flash. */
  thunder(delay: number): void {
    const context = this.context;
    if (!context || context.state !== 'running' || !this.effectsEnabled) return;
    const at = context.currentTime + delay;
    this.noise(at, 0.35, 0.18, 2400, this.ambientBus!, 'lowpass');
    this.noise(at + 0.05, 2.8, 0.32, 160, this.ambientBus!, 'lowpass');
    this.noise(at + 0.4, 2.2, 0.2, 110, this.ambientBus!, 'lowpass');
  }

  /** Cries: 'modern' (latest games), 'retro' (original sound chip, Gen 1–5; newer ones fall back to modern) or 'off'. */
  cryStyle: 'modern' | 'retro' | 'off' = 'modern';
  private cries = new Map<string, Promise<AudioBuffer | null>>();
  private cryBuffer(speciesId: number, style: 'modern' | 'retro'): Promise<AudioBuffer | null> {
    const folder = style === 'retro' && speciesId <= 649 ? 'legacy' : 'latest';
    const key = `${folder}/${speciesId}`;
    let pending = this.cries.get(key);
    if (!pending) {
      const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
      pending = fetch(`${base}cries/${key}.mp3`)
        .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error('missing'))))
        .then((data) => this.context!.decodeAudioData(data))
        .catch(() => null);
      this.cries.set(key, pending);
    }
    return pending;
  }
  /** Load a cry ahead of time, so it plays the moment it's needed. */
  preloadCry(speciesId: number): void {
    if (this.context && this.cryStyle !== 'off') void this.cryBuffer(speciesId, this.cryStyle);
  }
  /** Play a Pokémon's cry (shiny or not, it's the same cry). `pitch` lowers it slightly for a fainting Pokémon. */
  async cry(speciesId: number, options: { delay?: number; pitch?: number; volume?: number } = {}): Promise<void> {
    const context = this.context;
    if (!context || context.state !== 'running' || !this.effectsEnabled || this.volume === 0 || this.cryStyle === 'off' || speciesId < 1 || speciesId > 1025) return;
    const buffer = await this.cryBuffer(speciesId, this.cryStyle);
    if (!buffer) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = options.pitch ?? 1;
    const gain = context.createGain();
    gain.gain.value = 0.55 * (options.volume ?? 1);
    source.connect(gain).connect(this.effectsBus!);
    source.start(context.currentTime + (options.delay ?? 0));
  }

  play(effect: SoundEffect): void {
    const context = this.context;
    if (!context || context.state !== 'running' || !this.effectsEnabled || this.volume === 0) return;
    const at = context.currentTime + 0.005;
    const bus = this.effectsBus!;
    if (effect === 'step') {
      if (at - this.lastFootstep < 0.19) return;
      this.lastFootstep = at;
      this.noise(at, 0.065, 0.045, 420, bus);
    } else if (effect === 'splash') {
      // Rafting: an unhurried paddle stroke — a soft swish through the water and a little plop.
      if (at - this.lastFootstep < 0.95) return;
      this.lastFootstep = at;
      this.noise(at, 0.42, 0.045, 0, bus, 'bandpass', 650 + Math.random() * 150);
      this.noise(at + 0.08, 0.3, 0.025, 1800, bus);
      this.tone(210 + Math.random() * 30, at + 0.05, 0.14, 'sine', 0.035, 900, bus, 110);
    } else if (effect === 'door') {
      this.tone(392, at, 0.13, 'sine', 0.16, 2200, bus);
      this.tone(587, at + 0.11, 0.22, 'sine', 0.13, 2200, bus);
    } else if (effect === 'menu') this.tone(660, at, 0.085, 'triangle', 0.11, 2300, bus);
    else if (effect === 'encounter') {
      this.noise(at, 0.45, 0.12, 1300, bus);
      this.tone(130, at, 0.55, 'sawtooth', 0.13, 900, bus, 430);
    } else if (effect === 'reveal') this.tone(440, at, 0.16, 'triangle', 0.12, 2200, bus, 660);
    else if (effect === 'shiny') {
      for (const [i, midi] of [76, 80, 83, 88].entries()) this.tone(frequency(midi), at + i * 0.11, 0.28, 'sine', 0.15, 3200, bus);
    } else if (effect === 'attack') {
      this.noise(at, 0.11, 0.17, 1600, bus);
      this.tone(230, at, 0.14, 'sawtooth', 0.13, 1000, bus, 90);
    } else if (effect === 'ball') {
      this.tone(780, at, 0.11, 'sine', 0.15, 2400, bus, 420);
      this.tone(520, at + 0.13, 0.13, 'sine', 0.11, 2400, bus, 330);
    } else if (effect === 'catch' || effect === 'trade' || effect === 'evolve') {
      const notes = effect === 'evolve' ? [60, 64, 67, 72, 76] : [60, 64, 67, 72];
      notes.forEach((midi, i) => this.tone(frequency(midi), at + i * 0.12, 0.29, 'triangle', 0.15, 2600, bus));
    } else if (effect === 'run') this.tone(520, at, 0.22, 'triangle', 0.11, 1800, bus, 270);
    else if (effect === 'heal') {
      [67, 72, 76, 79].forEach((midi, i) => this.tone(frequency(midi), at + i * 0.15, 0.32, 'sine', 0.16, 3000, bus));
    } else if (effect === 'buy') {
      this.tone(660, at, 0.12, 'triangle', 0.13, 2400, bus);
      this.tone(880, at + 0.11, 0.2, 'triangle', 0.14, 2400, bus);
    } else if (effect === 'fish') {
      this.noise(at, 0.17, 0.11, 1400, bus);
      this.tone(320, at, 0.17, 'sine', 0.08, 1800, bus, 600);
    }
  }

  async setVisible(visible: boolean): Promise<void> {
    if (!this.context) return;
    try {
      if (visible) { await this.context.resume(); this.nextStep = this.context.currentTime + 0.08; }
      else await this.context.suspend();
    } catch { /* audio resumes on the next user gesture */ }
  }
}
