import type { Biome } from './world';

export type MusicScene = Biome | 'town' | 'city' | 'centre' | 'shop' | 'house' | 'battle';
export type SoundEffect = 'step' | 'splash' | 'door' | 'menu' | 'encounter' | 'reveal' | 'shiny' | 'attack' | 'ball' | 'catch' | 'run' | 'heal' | 'buy' | 'trade' | 'evolve' | 'fish';

interface MusicProfile {
  root: number;
  scale: readonly number[];
  bpm: number;
  voice: OscillatorType;
  density: number;
  brightness: number;
}

const major = [0, 2, 4, 5, 7, 9, 11];
const minor = [0, 2, 3, 5, 7, 8, 10];
const pentatonic = [0, 2, 4, 7, 9];
const profiles: Record<MusicScene, MusicProfile> = {
  grassland: { root: 60, scale: major, bpm: 105, voice: 'triangle', density: 0.66, brightness: 1900 },
  meadow: { root: 62, scale: [0, 2, 4, 6, 7, 9, 11], bpm: 92, voice: 'sine', density: 0.72, brightness: 2600 },
  forest: { root: 57, scale: pentatonic, bpm: 76, voice: 'triangle', density: 0.51, brightness: 1150 },
  jungle: { root: 62, scale: [0, 2, 3, 5, 7, 9, 10], bpm: 123, voice: 'square', density: 0.78, brightness: 1350 },
  mountain: { root: 57, scale: minor, bpm: 70, voice: 'sine', density: 0.46, brightness: 2500 },
  desert: { root: 62, scale: [0, 1, 4, 5, 7, 8, 10], bpm: 96, voice: 'triangle', density: 0.59, brightness: 1550 },
  swamp: { root: 56, scale: [0, 2, 3, 6, 7, 8, 11], bpm: 68, voice: 'sine', density: 0.48, brightness: 850 },
  tundra: { root: 61, scale: [0, 2, 4, 6, 7, 9, 11], bpm: 73, voice: 'sine', density: 0.54, brightness: 3000 },
  savanna: { root: 55, scale: [0, 2, 4, 5, 7, 9, 10], bpm: 112, voice: 'triangle', density: 0.73, brightness: 1700 },
  river: { root: 64, scale: pentatonic, bpm: 100, voice: 'sine', density: 0.79, brightness: 2400 },
  coast: { root: 64, scale: major, bpm: 89, voice: 'triangle', density: 0.65, brightness: 2300 },
  ocean: { root: 53, scale: minor, bpm: 62, voice: 'sine', density: 0.53, brightness: 1200 },
  town: { root: 60, scale: pentatonic, bpm: 98, voice: 'triangle', density: 0.72, brightness: 1900 },
  city: { root: 65, scale: major, bpm: 118, voice: 'square', density: 0.74, brightness: 1800 },
  centre: { root: 60, scale: major, bpm: 82, voice: 'sine', density: 0.59, brightness: 2200 },
  shop: { root: 67, scale: pentatonic, bpm: 111, voice: 'triangle', density: 0.74, brightness: 2200 },
  house: { root: 57, scale: pentatonic, bpm: 76, voice: 'sine', density: 0.53, brightness: 1600 },
  battle: { root: 52, scale: minor, bpm: 148, voice: 'sawtooth', density: 0.85, brightness: 1250 },
};

export function musicProfile(scene: MusicScene): Readonly<MusicProfile> { return profiles[scene]; }

/** A fresh, unseeded melody is composed for every 16-step phrase. */
export function composePhrase(scene: MusicScene, random: () => number = Math.random): Array<number | null> {
  const profile = profiles[scene];
  const notes: Array<number | null> = [];
  let degree = Math.floor(random() * profile.scale.length);
  for (let step = 0; step < 16; step++) {
    if (random() > profile.density || (step % 2 === 1 && random() < 0.38)) { notes.push(null); continue; }
    degree = Math.max(0, Math.min(profile.scale.length - 1, degree + Math.floor(random() * 5) - 2));
    const octave = random() < (scene === 'battle' ? 0.26 : 0.12) ? 12 : 0;
    notes.push(profile.root + profile.scale[degree] + octave);
  }
  if (!notes.some((note) => note !== null)) notes[0] = profile.root;
  return notes;
}

function frequency(midi: number): number { return 440 * 2 ** ((midi - 69) / 12); }

export class GameAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private effectsBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private scene: MusicScene = 'grassland';
  private musicEnabled = true;
  private effectsEnabled = true;
  private volume = 0.55;
  private nextStep = 0;
  private step = 0;
  private phrase: Array<number | null> = [];
  private previousPhrase = '';
  private lastFootstep = 0;

  async unlock(): Promise<void> {
    if (!this.musicEnabled && !this.effectsEnabled) return;
    if (!this.context) {
      if (!window.AudioContext) return;
      const context = new AudioContext();
      this.context = context;
      this.master = context.createGain();
      this.musicBus = context.createGain();
      this.effectsBus = context.createGain();
      this.musicBus.connect(this.master);
      this.effectsBus.connect(this.master);
      this.master.connect(context.destination);
      this.applyLevels();
      this.nextStep = context.currentTime + 0.06;
    }
    try { await this.context.resume(); } catch { /* browser may wait for another gesture */ }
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
    if (!this.context || !this.master || !this.musicBus || !this.effectsBus) return;
    const now = this.context.currentTime;
    this.master.gain.setTargetAtTime(this.volume, now, 0.04);
    this.musicBus.gain.setTargetAtTime(this.musicEnabled ? 0.58 : 0, now, 0.07);
    this.effectsBus.gain.setTargetAtTime(this.effectsEnabled ? 0.82 : 0, now, 0.04);
  }

  setScene(scene: MusicScene): void {
    if (scene === this.scene) return;
    this.scene = scene;
    this.step = 0;
    this.phrase = [];
    if (this.context) this.nextStep = this.context.currentTime + 0.12;
  }

  update(): void {
    const context = this.context;
    if (!context || context.state !== 'running' || !this.musicEnabled || this.volume === 0) return;
    if (this.nextStep < context.currentTime - 0.2) this.nextStep = context.currentTime + 0.02;
    let scheduled = 0;
    while (this.nextStep < context.currentTime + 0.2 && scheduled++ < 3) {
      this.scheduleStep(this.nextStep);
      this.nextStep += 30 / profiles[this.scene].bpm;
    }
  }

  private scheduleStep(at: number): void {
    const profile = profiles[this.scene];
    if (this.step % 16 === 0) {
      const phrase = composePhrase(this.scene);
      if (phrase.join(',') === this.previousPhrase) {
        const first = phrase.findIndex((note) => note !== null);
        const indexToChange = first < 0 ? 0 : first;
        const current = phrase[indexToChange] ?? profile.root;
        phrase[indexToChange] = current + (current >= profile.root + 12 ? -12 : 12);
      }
      this.phrase = phrase;
      this.previousPhrase = phrase.join(',');
    }
    const index = this.step % 16;
    const stepDuration = 30 / profile.bpm;
    const note = this.phrase[index];
    if (note !== null && note !== undefined) {
      const length = stepDuration * (Math.random() < 0.2 ? 1.65 : 0.82);
      this.tone(frequency(note), at, length, profile.voice, 0.092, profile.brightness, this.musicBus!);
    }
    if (index % 4 === 0) {
      const root = profile.root - (this.scene === 'battle' ? 12 : 24);
      const chordOffset = index === 8 ? profile.scale[Math.min(3, profile.scale.length - 1)] : 0;
      this.tone(frequency(root + chordOffset), at, stepDuration * 3.5, 'sine', 0.078, 500, this.musicBus!);
    }
    if (this.scene === 'battle' && index % 4 === 2) this.noise(at, 0.045, 0.09, 900, this.musicBus!);
    this.step++;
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

  private noise(at: number, length: number, loudness: number, cutoff: number, bus: AudioNode): void {
    const context = this.context;
    if (!context) return;
    if (!this.noiseBuffer) {
      const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * 0.6), context.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buffer;
    }
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    source.buffer = this.noiseBuffer;
    filter.type = 'lowpass'; filter.frequency.value = cutoff;
    envelope.gain.setValueAtTime(Math.max(0.0002, loudness), at);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter).connect(envelope).connect(bus);
    source.start(at);
    source.stop(at + length);
    source.onended = () => { source.disconnect(); filter.disconnect(); envelope.disconnect(); };
  }

  play(effect: SoundEffect): void {
    const context = this.context;
    if (!context || context.state !== 'running' || !this.effectsEnabled || this.volume === 0) return;
    const at = context.currentTime + 0.005;
    const bus = this.effectsBus!;
    if (effect === 'step' || effect === 'splash') {
      if (at - this.lastFootstep < 0.19) return;
      this.lastFootstep = at;
      this.noise(at, effect === 'splash' ? 0.13 : 0.065, effect === 'splash' ? 0.075 : 0.045, effect === 'splash' ? 1000 : 420, bus);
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
