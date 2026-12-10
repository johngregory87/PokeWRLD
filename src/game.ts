import { RELEASED_SPECIES, availableEncounterPool, availableMoves, displayName, encounterPool, livesIn, homeRegion, minimumWildLevel, move, randomStarter, RARITY_WEIGHT, rarityOf, ROSTER_VERSION, SPECIES, species, STARTER_IDS, typeEffectiveness, type Move, type Species, isStarterFamily } from './species';
import type { Biome } from './world';
import { CAMP_KIT_PRICE } from './camp';
import type { TrainerSpec } from './trainers';
import type { Quest } from './quests';
import { abilityOf, boosterFor, HELD_ITEMS, PINCH_TYPE, type HeldItemId, rollAbilitySlot, abilityName } from './abilities';
import type { Rarity } from './species';

const GRANT_BASE: Record<Rarity, number> = { common: 60, uncommon: 120, rare: 250, 'very rare': 500, legendary: 2500, mythical: 4000 };

/** What the PC pays for a Pokémon: rarer, stronger and higher-level ones are worth more; shinies ×5. */
/** What Professor Oak pays for a Pokémon sent to him for research: rarer, stronger and shiny ones help him most. */
export function researchGrant(mon: { speciesId: number; level: number; shiny?: boolean }): number {
  const entry = species(mon.speciesId);
  const total = entry.stats.reduce((sum, stat) => sum + stat, 0);
  const value = GRANT_BASE[rarityOf(entry)] * (total / 300) * (1 + mon.level / 20) * (mon.shiny ? 5 : 1);
  return Math.max(20, Math.round(value / 10) * 10);
}

export interface Pokemon {
  uid: string;
  speciesId: number;
  level: number;
  xp: number;
  hp: number;
  shiny: boolean;
  pp?: Record<string, number>;
  status?: 'burn' | 'poison' | 'paralysis' | 'sleep' | 'freeze' | null;
  statusTurns?: number;
  /** Held item, if any. */
  held?: HeldItemId | null;
  /** Individual values (0–31) for HP, Attack, Defense, Sp. Atk, Sp. Def, Speed. Older Pokémon count as 15s. */
  ivs?: number[];
  /** Effort values earned in battle (max 252 per stat, 510 in all). */
  evs?: number[];
  /** Nature (0–24, see NATURES). Older Pokémon have none, which counts as neutral. */
  nature?: number;
  /** Which of its species' abilities it has: 0 or 1 (regular) or 2 (hidden). */
  abilitySlot?: number;
  /** The moves it knows (up to four move ids). Wild and older Pokémon have none stored: they know the last four they learned. */
  moves?: number[];
}

export interface SaveData {
  version: 2;
  rosterVersion: string;
  seed: string;
  x: number;
  z: number;
  heading: number;
  /** False until Professor Oak hands over the Pokédex and map (new games start without them). */
  pokedex?: boolean;
  /** The Itemfinder: hidden items only sparkle (and can be picked up) once you have one. */
  itemFinder?: boolean;
  /** The Ball Return: sometimes gives back a ball that a Pokémon broke free from. */
  ballReturn?: boolean;
  /** Moves a Pokémon wants to learn but has no room for: you choose one to forget, or skip it. */
  pendingMoves?: Array<{ uid: string; moveId: number }>;
  /** The last Pokémon Centre you healed at (per world): where you wake up if your whole party faints. */
  lastCentre?: { seed: string; name: string; x: number; z: number; doorX: number; doorZ: number; heading: number };
  /** Valuables to sell at a Poké Mart. */
  nuggets?: number;
  bigNuggets?: number;
  inside?: { x: number; z: number; px: number; pz: number; tent?: boolean };
  /** Owns the camping kit, and where the tent is pitched (if it is). */
  campKit?: boolean;
  camp?: { x: number; z: number; heading: number } | null;
  money: number;
  balls: number;
  greatBalls: number;
  ultraBalls: number;
  potions: number;
  stones: number;
  linkCables: number;
  surf: boolean;
  rod: boolean;
  tracker: boolean;
  party: Pokemon[];
  storage: Pokemon[];
  seen: number[];
  caught: number[];
  shinySeen: number[];
  shinyCaught: number[];
  trades: string[];
  trackedSpeciesId: number | null;
  trackedMisses: number;
  trackedLocationIndex: number;
  /** Trainer profile (added after v2; optional so older saves stay valid). */
  trainerName?: string;
  /** World units walked or sailed, roughly metres. */
  distance?: number;
  /** Seconds played. */
  playTime?: number;
  createdAt?: number;
  savedAt?: number;
  /** Game hours elapsed since the adventure began (the clock reads time % 24). */
  time?: number;
  berries?: number;
  /** Berry bush key → game time it was last picked. */
  harvested?: Record<string, number>;
  /** The seed this adventure began in, and other worlds visited by ticket (most recent first). */
  homeSeed?: string;
  /** Map cells explored, per world seed. */
  explored?: Record<string, string[]>;
  /** Towns and cities you've walked into, per world ("gx,gz"), not counting the starting town. */
  towns?: Record<string, string[]>;
  /** Gym badges earned (badge ids are per world). */
  badges?: Array<{ id: string; name: string; type: string; colour: string; city: string; seed: string }>;
  /** Trainers already beaten, per world: "seed|key". */
  beaten?: string[];
  /** Townsfolk quests in progress, and the ids of those finished. */
  quests?: Quest[];
  /** Hidden items picked up, per world: "seed|item:x,z". */
  found?: string[];
  /** Held items in the bag, by id. */
  heldItems?: Partial<Record<HeldItemId, number>>;
  /** Legendary shrines: "seed|key" → 'caught', or the game day it fled until. */
  legends?: Record<string, 'caught' | number>;
  questsDone?: string[];
  visitedWorlds?: string[];
}

export interface Battle {
  wild: Pokemon;
  log: string;
  playerStages: Record<number, number>;
  wildStages: Record<number, number>;
  playerConfusion: number;
  wildConfusion: number;
  playerSeeded: boolean;
  wildSeeded: boolean;
  playerProtected: boolean;
  wildProtected: boolean;
  playerCritBoost: boolean;
  wildCritBoost: boolean;
  playerAquaRing: boolean;
  wildAquaRing: boolean;
  playerWish: number;
  wildWish: number;
  lastPlayerDamage: number;
  lastWildDamage: number;
  lastPlayerDamageClass: Move['damageClass'] | null;
  lastWildDamageClass: Move['damageClass'] | null;
  /** Set for battles against another trainer: their team and which Pokémon is out. */
  trainer?: TrainerSpec & { party: Pokemon[]; index: number };
  /** A legendary encounter: its shrine key. */
  legend?: string;
  /** Where the encounter happened (grass or water), for the battle backdrop. */
  habitat?: 'grass' | 'water';
  /** A two-turn move being charged (move id), a turn lost to recharging, and Protect used in a row. */
  playerCharge?: number;
  wildCharge?: number;
  playerRecharge?: boolean;
  wildRecharge?: boolean;
  playerProtectChain?: number;
  wildProtectChain?: number;
  /** Flinching this turn, and Flash Fire's boost. */
  playerFlinch?: boolean;
  wildFlinch?: boolean;
  playerFlashFire?: boolean;
  wildFlashFire?: boolean;
}

export const RAFT_PRICE = 1000;
export const SHINY_ODDS = 4096;
export const ROD_PRICE = 300;
export const TRACKER_PRICE = 5000;
export const ITEM_FINDER_PRICE = 750;
export const BALL_RETURN_PRICE = 800;
/** With a Ball Return, the chance of getting a ball back when a Pokémon breaks free. */
export const BALL_RETURN_ODDS: Record<BallKind, number> = { poke: 1 / 5, great: 1 / 7, ultra: 1 / 12 };
export const WILD_STARTER_TOWNS = 5;
/** Wild Pokémon levels: 1–3 below your strongest able Pokémon, and at least level 2. */
export function wildLevelRange(highest: number): [number, number] {
  const top = Math.max(2, highest - 1);
  return [Math.max(2, highest - 3), top];
}
export const BERRY_HEAL_FRACTION = 0.1;
export const BERRY_REGROW_HOURS = 24 * 7;
/** Night-active lines beyond the Ghost and Dark types. */
const NOCTURNAL_IDS = new Set([
  41, 42, 169, 43, 44, 45, 182, 92, 93, 94, 163, 164, 167, 168, 197, 198, 200, 215, 228, 229, 302, 353, 354, 355, 356, 477,
  401, 402, 425, 426, 429, 430, 491, 509, 510, 527, 528, 607, 608, 609, 714, 715, 734, 735, 821, 822, 823, 885, 886, 887,
]);
export interface EncounterConditions {
  weather?: string;
  hour?: number;
  /** Special places: a churchyard, or high ground above the snowline. */
  place?: 'churchyard' | 'peak' | 'cave' | 'ruins' | 'lighthouse' | null;
}

/** Which types are out and about in these conditions, and how much more likely they are. */
export function encounterMood(c: EncounterConditions, night: boolean): { types: string[]; boost: number; rareVisitors: boolean; label: string | null } {
  const hour = (c.hour ?? 12) % 24;
  if (c.place === 'churchyard' && night) return { types: ['ghost'], boost: 6, rareVisitors: false, label: 'Churchyard at night — ghosts about!' };
  if (c.place === 'cave') return { types: ['rock', 'ground', 'poison', 'dark', 'steel'], boost: 4, rareVisitors: false, label: 'Deep in the cave' };
  if (c.place === 'ruins') return { types: ['psychic', 'ghost', 'rock'], boost: 4, rareVisitors: false, label: 'Ancient ruins' };
  if (c.place === 'lighthouse') return { types: ['electric', 'flying', 'water'], boost: 2.5, rareVisitors: false, label: 'By the lighthouse — Electric, Flying and Water types about' };
  if (c.place === 'peak') return { types: ['ice'], boost: 3, rareVisitors: false, label: 'Snowy peak — Ice types about' };
  if (c.weather === 'storm') return { types: ['electric', 'water'], boost: 2.5, rareVisitors: false, label: 'Storm — Electric types about' };
  if (c.weather === 'rain') return { types: ['water'], boost: 2.5, rareVisitors: false, label: 'Rain — Water types about' };
  if (c.weather === 'snow') return { types: ['ice'], boost: 3, rareVisitors: false, label: 'Snow — Ice types about' };
  if (c.weather === 'sandstorm') return { types: ['ground', 'rock'], boost: 2.5, rareVisitors: false, label: 'Sandstorm — Ground and Rock types about' };
  if (c.weather === 'fog') return { types: ['ghost', 'psychic'], boost: 2, rareVisitors: false, label: 'Fog — Ghost and Psychic types about' };
  if (hour >= 5 && hour < 7) return { types: [], boost: 1, rareVisitors: true, label: 'Dawn — rare Pokémon about' };
  if (night) return { types: ['ghost', 'dark'], boost: 2, rareVisitors: false, label: 'Night — Ghost and Dark types about' };
  if (c.weather === 'clear' && hour >= 11 && hour < 16) return { types: ['fire', 'grass'], boost: 1.6, rareVisitors: false, label: 'Sunny — Fire and Grass types about' };
  return { types: [], boost: 1, rareVisitors: false, label: null };
}

export function isNocturnal(entry: Species): boolean {
  return entry.types.includes('ghost') || entry.types.includes('dark') || NOCTURNAL_IDS.has(entry.id);
}
export const FISHING_SPECIES_IDS = [129, 60, 118, 72, 194, 270] as const;
export type BallKind = 'poke' | 'great' | 'ultra';
export const BALLS = {
  poke: { name: 'Poké Ball', price: 200, multiplier: 1, inventory: 'balls' },
  great: { name: 'Great Ball', price: 600, multiplier: 1.5, inventory: 'greatBalls' },
  ultra: { name: 'Ultra Ball', price: 1200, multiplier: 2, inventory: 'ultraBalls' },
} as const;
const TRACKER_REGION_OFFSETS: ReadonlyArray<readonly [number, number]> = [[0, 0], [2, 0], [0, 2], [-2, 0], [0, -2], [2, 2], [-2, 2], [-2, -2], [2, -2]];

const favouredBiomes: Record<string, Biome[]> = {
  normal: ['grassland', 'meadow', 'savanna'], fire: ['desert', 'savanna', 'mountain'], water: ['river', 'coast', 'ocean', 'swamp'], electric: ['grassland', 'mountain'],
  grass: ['forest', 'jungle', 'meadow'], ice: ['tundra', 'mountain'], fighting: ['mountain', 'grassland'], poison: ['swamp', 'jungle'],
  ground: ['desert', 'mountain', 'savanna'], flying: ['coast', 'mountain', 'grassland'], psychic: ['meadow', 'forest'], bug: ['forest', 'jungle', 'swamp'],
  rock: ['mountain', 'desert', 'coast'], ghost: ['swamp', 'forest'], dragon: ['mountain', 'ocean'], dark: ['forest', 'jungle'],
  steel: ['mountain', 'desert'], fairy: ['meadow', 'forest'],
};

/** The 25 natures, in the games' order: each raises one stat by 10% and lowers another (or neither). */
export const NATURES = ['Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty', 'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax', 'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive', 'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash', 'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky'] as const;
/** Nature rows/columns run Attack, Defense, Speed, Sp. Atk, Sp. Def — as stat indices: */
const NATURE_STATS = [1, 2, 5, 3, 4];
export const STAT_NAMES = ['HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'];
export function natureEffect(nature: number | undefined): { up: number; down: number } | null {
  if (nature === undefined) return null;
  const up = NATURE_STATS[Math.floor(nature / 5)], down = NATURE_STATS[nature % 5];
  return up === down ? null : { up, down };
}
export const EV_STAT_MAX = 252;
export const EV_TOTAL_MAX = 510;

/** The main-series stat formulas, with each Pokémon's own IVs, EVs and nature. */
export function hpAt(mon: Pokemon, level: number): number {
  if (mon.speciesId === 292) return 1; // Shedinja
  return Math.floor(((2 * species(mon.speciesId).stats[0] + (mon.ivs?.[0] ?? 15) + Math.floor((mon.evs?.[0] ?? 0) / 4)) * level) / 100) + level + 10;
}
export function maxHp(mon: Pokemon): number { return hpAt(mon, mon.level); }

export function stat(mon: Pokemon, index: number): number {
  const raw = Math.floor(((2 * species(mon.speciesId).stats[index] + (mon.ivs?.[index] ?? 15) + Math.floor((mon.evs?.[index] ?? 0) / 4)) * mon.level) / 100) + 5;
  const effect = natureEffect(mon.nature);
  return Math.floor(raw * (effect?.up === index ? 1.1 : effect?.down === index ? 0.9 : 1));
}

/** Total experience needed to reach a level, by the species' experience group (as in the games). */
export function xpForLevel(speciesId: number, level: number): number {
  const n = Math.max(1, Math.min(100, level));
  if (n === 1) return 0;
  const cube = n ** 3;
  switch (species(speciesId).growthRate) {
    case 1: return Math.floor(5 * cube / 4);
    case 3: return Math.floor(4 * cube / 5);
    case 4: return Math.max(0, Math.floor(6 * cube / 5 - 15 * n * n + 100 * n - 140));
    case 5: return n <= 50 ? Math.floor(cube * (100 - n) / 50) : n <= 68 ? Math.floor(cube * (150 - n) / 100) : n <= 98 ? Math.floor(cube * Math.floor((1911 - 10 * n) / 3) / 500) : Math.floor(cube * (160 - n) / 100);
    case 6: return n <= 15 ? Math.floor(cube * (Math.floor((n + 1) / 3) + 24) / 50) : n <= 36 ? Math.floor(cube * (n + 14) / 50) : Math.floor(cube * (Math.floor(n / 2) + 32) / 50);
    default: return cube;
  }
}

/** Experience for defeating a Pokémon (Gen 5 formula, which scales with the level gap). */
export function experienceFor(defeated: Pokemon, winner: Pokemon, trainer: boolean): number {
  const L = defeated.level, Lp = winner.level;
  const base = species(defeated.speciesId).baseExp * L / 5 * (trainer ? 1.5 : 1);
  const scaled = Math.floor(base * Math.pow((2 * L + 10) / (L + Lp + 10), 2.5)) + 1;
  return Math.floor(scaled * (winner.held === 'lucky-egg' ? 1.5 : 1));
}

/** Gain levels from experience; returns whether it levelled. Max HP growth is added to current HP. */
export function applyExperience(mon: Pokemon, xp: number): boolean {
  const oldLevel = mon.level, oldMax = maxHp(mon);
  mon.xp += xp;
  while (mon.level < 100 && mon.xp >= xpForLevel(mon.speciesId, mon.level + 1)) mon.level++;
  if (mon.level >= 100) mon.xp = Math.min(mon.xp, xpForLevel(mon.speciesId, 100));
  if (mon.level > oldLevel && mon.hp > 0) mon.hp += maxHp(mon) - oldMax;
  return mon.level > oldLevel;
}

/** Effort values for beating a Pokémon. */
export function gainEffort(mon: Pokemon, defeated: Pokemon): void {
  const yieldValues = species(defeated.speciesId).evYield ?? [];
  const evs = mon.evs ??= [0, 0, 0, 0, 0, 0];
  const oldMax = maxHp(mon);
  for (let i = 0; i < 6; i++) {
    const room = Math.min(EV_STAT_MAX - evs[i], EV_TOTAL_MAX - evs.reduce((sum, value) => sum + value, 0));
    evs[i] += Math.max(0, Math.min(room, yieldValues[i] ?? 0));
  }
  if (mon.hp > 0) mon.hp = Math.min(maxHp(mon), mon.hp + maxHp(mon) - oldMax);
}

/** Pixilate and friends turn Normal moves into their own type. */
const TYPE_SKINS: Record<string, string> = { aerilate: 'flying', pixilate: 'fairy', refrigerate: 'ice', galvanize: 'electric' };
/** Abilities that make a Pokémon immune to one type (for the trainer AI's sums). */
const ABSORBS: Record<string, string> = { levitate: 'ground', 'volt-absorb': 'electric', 'lightning-rod': 'electric', 'motor-drive': 'electric', 'water-absorb': 'water', 'storm-drain': 'water', 'dry-skin': 'water', 'sap-sipper': 'grass', 'flash-fire': 'fire', 'well-baked-body': 'fire', 'earth-eater': 'ground' };
const BITE_MOVES = new Set(['bite', 'crunch', 'fire-fang', 'ice-fang', 'thunder-fang', 'poison-fang', 'psychic-fangs', 'hyper-fang', 'super-fang', 'jaw-lock', 'fishious-rend']);
const PULSE_MOVES = new Set(['water-pulse', 'dark-pulse', 'dragon-pulse', 'aura-sphere', 'origin-pulse', 'terrain-pulse', 'heal-pulse']);
const SLICING_MOVES = new Set(['cut', 'slash', 'fury-cutter', 'air-cutter', 'razor-leaf', 'leaf-blade', 'night-slash', 'psycho-cut', 'x-scissor', 'air-slash', 'cross-poison', 'aerial-ace', 'sacred-sword', 'razor-shell', 'secret-sword', 'solar-blade', 'stone-axe', 'ceaseless-edge', 'aqua-cutter', 'kowtow-cleave', 'bitter-blade', 'population-bomb', 'behemoth-blade', 'tachyon-cutter', 'mighty-cleave']);
const SOUND_MOVES = new Set(['growl', 'roar', 'sing', 'supersonic', 'screech', 'snore', 'uproar', 'hyper-voice', 'bug-buzz', 'chatter', 'round', 'echoed-voice', 'relic-song', 'snarl', 'disarming-voice', 'boomburst', 'perish-song', 'metal-sound', 'grass-whistle', 'noble-roar', 'parting-shot', 'confide', 'sparkling-aria', 'clanging-scales', 'overdrive', 'torch-song', 'alluring-voice', 'psychic-noise', 'heal-bell']);
const BALL_MOVES = new Set(['shadow-ball', 'sludge-bomb', 'seed-bomb', 'energy-ball', 'focus-blast', 'aura-sphere', 'electro-ball', 'gyro-ball', 'weather-ball', 'mud-bomb', 'egg-bomb', 'zap-cannon', 'octazooka', 'rock-blast', 'magnet-bomb', 'acid-spray', 'mist-ball', 'pollen-puff', 'pyro-ball', 'barrage', 'beak-blast', 'bullet-seed', 'ice-ball', 'syrup-bomb', 'searing-shot', 'rock-wrecker']);
/** A damaging move with an added effect (what Sheer Force trades for power). */
function hasSecondaryEffect(chosen: Move): boolean {
  if (chosen.damageClass === 'status') return false;
  return (chosen.ailment !== 'none' && chosen.ailmentChance > 0) || chosen.flinchChance > 0 || (chosen.statChanges.length > 0 && chosen.statChance > 0 && chosen.category !== 'damage-raise');
}

/** Moves that need a turn to charge (the semi-invulnerable ones hide the user while they do). */
const CHARGE_MOVES: Record<string, string> = {
  'solar-beam': 'absorbed light', 'solar-blade': 'absorbed light', 'sky-attack': 'became cloaked in a harsh light', 'skull-bash': 'tucked in its head',
  'razor-wind': 'whipped up a whirlwind', 'freeze-shock': 'became cloaked in a freezing light', 'ice-burn': 'became cloaked in freezing air', 'geomancy': 'is absorbing power',
  'meteor-beam': 'is overflowing with space power', 'electro-shot': 'absorbed electricity', 'fly': 'flew up high', 'bounce': 'sprang up', 'dig': 'burrowed underground',
  'dive': 'hid underwater', 'phantom-force': 'vanished instantly', 'shadow-force': 'vanished instantly', 'sky-drop': 'flew up high',
};
const SEMI_INVULNERABLE = new Set(['fly', 'bounce', 'dig', 'dive', 'phantom-force', 'shadow-force', 'sky-drop']);
/** Moves that leave the user unable to move next turn. */
const RECHARGE_MOVES = new Set(['hyper-beam', 'giga-impact', 'blast-burn', 'hydro-cannon', 'frenzy-plant', 'rock-wrecker', 'roar-of-time', 'prismatic-laser', 'eternabeam', 'meteor-assault']);
/** Moves where the user faints. */
const SELF_KO_MOVES = new Set(['self-destruct', 'explosion', 'misty-explosion']);
const PROTECT_MOVES = new Set(['protect', 'detect', 'kings-shield', 'spiky-shield', 'baneful-bunker', 'obstruct', 'silk-trap', 'burning-bulwark']);

export function makePokemon(speciesId: number, level: number, shiny = false): Pokemon {
  const mon: Pokemon = { uid: crypto.randomUUID(), speciesId, level, xp: xpForLevel(speciesId, level), hp: 0, shiny, pp: {}, status: null, statusTurns: 0, ivs: Array.from({ length: 6 }, () => Math.floor(Math.random() * 32)), evs: [0, 0, 0, 0, 0, 0], nature: Math.floor(Math.random() * 25), abilitySlot: rollAbilitySlot(speciesId) };
  mon.hp = maxHp(mon);
  return mon;
}

export function monName(mon: Pokemon): string { return `${mon.shiny ? 'Shiny ' : ''}${displayName(species(mon.speciesId).name)}`; }

export function xpProgress(mon: Pokemon): { earned: number; needed: number; percent: number } {
  const base = xpForLevel(mon.speciesId, mon.level);
  const needed = Math.max(1, xpForLevel(mon.speciesId, mon.level + 1) - base);
  const earned = Math.max(0, Math.min(needed, mon.xp - base));
  return { earned, needed, percent: earned / needed * 100 };
}

/** What a Poké Mart pays for treasure. Nuggets are rare finds, so they're worth a lot. */
export const NUGGET_PRICES = { nugget: 5000, bignugget: 20000 } as const;

export class Game {
  data: SaveData;
  battle: Battle | null = null;

  constructor(data: SaveData) {
    this.data = data;
    // Experience groups arrived later: keep every Pokémon at its level, with XP inside that level's range.
    for (const mon of [...(data.party ?? []), ...(data.storage ?? [])]) {
      if (!mon?.speciesId) continue;
      const floor = xpForLevel(mon.speciesId, mon.level), next = mon.level >= 100 ? floor : xpForLevel(mon.speciesId, mon.level + 1) - 1;
      mon.xp = Math.max(floor, Math.min(next, mon.xp ?? floor));
      // Pokémon from before natures and IVs get their own, picked from their ID so they never change.
      if (mon.nature === undefined || !mon.ivs) {
        let h = 2166136261;
        for (const ch of String(mon.uid)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
        const next = () => { h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
        mon.nature ??= Math.floor(next() * 25);
        mon.ivs ??= Array.from({ length: 6 }, () => Math.floor(next() * 32));
        mon.evs ??= [0, 0, 0, 0, 0, 0];
        mon.hp = Math.min(mon.hp, maxHp(mon));
      }
      // Pokémon from before real abilities get one of their species' regular abilities, fixed by their ID.
      if (mon.abilitySlot === undefined) {
        let h = 0;
        for (const ch of String(mon.uid)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
        mon.abilitySlot = rollAbilitySlot(mon.speciesId, () => ((h = (h * 1103515245 + 12345) >>> 0) / 4294967296) * 1.06 + 0.06);
      }
    }
  }

  static fresh(seed: string, starterId: number | null = randomStarter(), starterShiny = false, trainerName = 'Trainer'): Game {
    if (starterId === null) {
      // A brand-new adventure: no Pokémon yet — Professor Oak hands one over at his lab.
      const game = Game.fresh(seed, STARTER_IDS[0], false, trainerName);
      Object.assign(game.data, { party: [], seen: [], caught: [], shinySeen: [], shinyCaught: [], pokedex: false });
      return game;
    }
    if (!(STARTER_IDS as readonly number[]).includes(starterId)) throw new Error(`Invalid starter ${starterId}`);
    return new Game({ version: 2, rosterVersion: ROSTER_VERSION, seed, x: 1.5, z: 1.5, heading: Math.PI, money: 500, balls: 8, greatBalls: 0, ultraBalls: 0, potions: 3, stones: 0, linkCables: 0, surf: false, rod: false, tracker: false, party: [makePokemon(starterId, 5, starterShiny)], storage: [], seen: [starterId], caught: [starterId], shinySeen: starterShiny ? [starterId] : [], shinyCaught: starterShiny ? [starterId] : [], trades: [], trackedSpeciesId: null, trackedMisses: 0, trackedLocationIndex: 0 , trainerName: trainerName.trim().slice(0, 14) || 'Trainer', distance: 0, playTime: 0, createdAt: Date.now(), time: 8, berries: 0, harvested: {} });
  }

  /** Sell all your Nuggets (₽5,000) or Big Nuggets (₽20,000) at a Poké Mart. */
  sellNuggets(kind: 'nugget' | 'bignugget'): string {
    const big = kind === 'bignugget';
    const count = (big ? this.data.bigNuggets : this.data.nuggets) ?? 0;
    if (count <= 0) return '';
    const total = count * (big ? NUGGET_PRICES.bignugget : NUGGET_PRICES.nugget);
    this.data.money += total;
    if (big) this.data.bigNuggets = 0; else this.data.nuggets = 0;
    return `Sold ${count} ${big ? 'Big Nugget' : 'Nugget'}${count === 1 ? '' : 's'} for ₽${total.toLocaleString()}.`;
  }

  /** Remember a newly discovered town; returns true the first time. */
  discoverTown(gx: number, gz: number): boolean {
    if (gx === 0 && gz === 0) return false;
    const list = ((this.data.towns ??= {})[this.data.seed] ??= []);
    const key = `${gx},${gz}`;
    if (list.includes(key)) return false;
    list.push(key);
    return true;
  }
  get townsDiscovered(): number { return this.data.towns?.[this.data.seed]?.length ?? 0; }
  /** Starter Pokémon only start turning up in the wild after you've found this many towns beyond the first. */
  get wildStartersUnlocked(): boolean { return this.townsDiscovered >= WILD_STARTER_TOWNS; }

  get hasPokedex(): boolean { return this.data.pokedex !== false; }
  get hasPokemon(): boolean { return this.data.party.length + this.data.storage.length > 0; }

  /** Professor Oak's gift: your first Pokémon, plus the Pokédex and map. */
  chooseStarter(speciesId: number, shiny = false): boolean {
    if (this.hasPokemon || !(STARTER_IDS as readonly number[]).includes(speciesId)) return false;
    this.data.party.push(makePokemon(speciesId, 5, shiny));
    for (const list of [this.data.seen, this.data.caught]) if (!list.includes(speciesId)) list.push(speciesId);
    if (shiny) for (const list of [this.data.shinySeen, this.data.shinyCaught]) if (!list.includes(speciesId)) list.push(speciesId);
    this.data.pokedex = true;
    return true;
  }

  /** Move a party Pokémon to a new position (0 = first). Not during battle. */
  movePartyMember(uid: string, to: number): boolean {
    if (this.battle) return false;
    const from = this.data.party.findIndex((mon) => mon.uid === uid);
    if (from < 0 || to < 0 || to >= this.data.party.length || from === to) return false;
    const [mon] = this.data.party.splice(from, 1);
    this.data.party.splice(to, 0, mon);
    return true;
  }

  /**
   * The level wild Pokémon and trainers are matched to: your strongest Pokémon that can still battle
   * (so a fainted high-level Pokémon doesn't make encounters too tough for the rest of your team).
   */
  get levelBasis(): number {
    const able = this.data.party.filter((mon) => mon.hp > 0);
    return Math.max(1, ...(able.length ? able : this.data.party).map((mon) => mon.level));
  }

  get lead(): Pokemon { return this.data.party.find((mon) => mon.hp > 0) ?? this.data.party[0]; }
  movesFor(mon: Pokemon): Move[] {
    const stored = mon.moves?.filter((id) => id > 0).map((id) => move(id));
    const moves = stored?.length ? stored : availableMoves(mon.speciesId, mon.level);
    return moves.every((entry) => this.ppFor(mon, entry) <= 0) ? [move(0)] : moves;
  }

  ppFor(mon: Pokemon, chosen: Move): number {
    if (chosen.id === 0) return 1;
    mon.pp ??= {};
    mon.pp[chosen.id] ??= chosen.pp;
    return mon.pp[chosen.id];
  }

  private stages(player: boolean): Record<number, number> { return player ? this.battle!.playerStages : this.battle!.wildStages; }

  private battleStat(mon: Pokemon, index: number, player: boolean, critical: 'attack' | 'defense' | 'ignore' | null = null): number {
    let stage = this.stages(player)[index + 1] ?? 0;
    if (critical === 'attack') stage = Math.max(0, stage);
    if (critical === 'defense') stage = Math.min(0, stage);
    if (critical === 'ignore') stage = 0;
    const factor = stage >= 0 ? (2 + stage) / 2 : 2 / (2 - stage);
    const quickFeet = index === 5 && mon.status && abilityOf(mon) === 'quick-feet';
    const paralysis = index === 5 && mon.status === 'paralysis' && !quickFeet ? 0.5 : 1;
    return Math.max(1, Math.floor(stat(mon, index) * factor * paralysis * (quickFeet ? 1.5 : 1)));
  }

  private variablePower(attacker: Pokemon, defender: Pokemon, chosen: Move, player: boolean): number {
    if (chosen.power > 0) return chosen.power;
    const name = chosen.name;
    const weight = species(defender.speciesId).weight;
    if (name === 'low-kick' || name === 'grass-knot') return weight < 10 ? 20 : weight < 25 ? 40 : weight < 50 ? 60 : weight < 100 ? 80 : weight < 200 ? 100 : 120;
    if (name === 'heavy-slam' || name === 'heat-crash') {
      const ratio = species(attacker.speciesId).weight / Math.max(0.1, weight);
      return ratio >= 5 ? 120 : ratio >= 4 ? 100 : ratio >= 3 ? 80 : ratio >= 2 ? 60 : 40;
    }
    if (name === 'gyro-ball') return Math.max(1, Math.min(150, Math.floor(25 * this.battleStat(defender, 5, !player) / this.battleStat(attacker, 5, player))));
    if (name === 'electro-ball') {
      const ratio = this.battleStat(attacker, 5, player) / this.battleStat(defender, 5, !player);
      return ratio >= 4 ? 150 : ratio >= 3 ? 120 : ratio >= 2 ? 80 : ratio >= 1 ? 60 : 40;
    }
    if (name === 'flail' || name === 'reversal') {
      const ratio = attacker.hp / maxHp(attacker);
      return ratio <= 1 / 48 ? 200 : ratio <= 1 / 5 ? 150 : ratio <= 7 / 20 ? 100 : ratio <= 17 / 25 ? 80 : ratio <= 11 / 16 ? 40 : 20;
    }
    if (name === 'crush-grip') return Math.max(1, Math.floor(120 * defender.hp / maxHp(defender)));
    if (name === 'present') return [40, 40, 40, 80, 80, 120][Math.floor(Math.random() * 6)];
    if (name === 'beat-up') return 10 * (player ? this.data.party.filter((mon) => mon.hp > 0).length : 1);
    return 0;
  }

  /** The last hit's critical and type effectiveness, for the battle messages. */
  private lastHit = { critical: false, effectiveness: 1 };

  /** Critical hit chance by stage (Gen 7+): 1/24, 1/8, 1/2, then always. */
  private criticalChance(attacker: Pokemon, defender: Pokemon, chosen: Move, player: boolean): number {
    const theirs = abilityOf(defender);
    if (theirs === 'battle-armor' || theirs === 'shell-armor') return 0;
    if (abilityOf(attacker) === 'merciless' && defender.status === 'poison') return 1;
    const stage = ((player ? this.battle!.playerCritBoost : this.battle!.wildCritBoost) ? 2 : 0) + Math.max(0, chosen.critRate ?? 0) + (abilityOf(attacker) === 'super-luck' ? 1 : 0);
    return stage >= 3 ? 1 : [1 / 24, 1 / 8, 1 / 2][stage];
  }

  /** The type a move really has (Pixilate and friends turn Normal moves into their own type). */
  moveType(attacker: Pokemon, chosen: Move): string {
    const own = abilityOf(attacker);
    if (chosen.id === 0) return chosen.type;
    if (own === 'normalize') return 'normal';
    if (chosen.type === 'normal' && TYPE_SKINS[own]) return TYPE_SKINS[own];
    return chosen.type;
  }

  /** Type effectiveness, with Scrappy letting Normal and Fighting moves hit Ghosts. */
  private effectivenessOf(attacker: Pokemon, defender: Pokemon, type: string): number {
    const types = species(defender.speciesId).types;
    if (abilityOf(attacker) === 'scrappy' && (type === 'normal' || type === 'fighting') && types.includes('ghost')) return typeEffectiveness(type, types.filter((t) => t !== 'ghost'));
    return typeEffectiveness(type, types);
  }

  /**
   * Abilities that make a Pokémon immune to a move (returns the rest of the battle message), absorbing it for
   * healing or a boost where the ability does. null if the move gets through.
   */
  private abilityImmunity(attacker: Pokemon, defender: Pokemon, chosen: Move, type: string, defenderIsPlayer: boolean): string | null {
    const theirs = abilityOf(defender);
    const named = `${monName(defender)}'s ${abilityName(theirs)}`;
    const heal = (fraction: number) => {
      const healed = Math.min(maxHp(defender) - defender.hp, Math.max(1, Math.floor(maxHp(defender) * fraction)));
      defender.hp += healed;
      return healed ? `${named} restored ${healed} HP!` : `${named} made it useless.`;
    };
    if (theirs === 'levitate' && type === 'ground' && chosen.damageClass !== 'status') return `${monName(defender)} floated over it with Levitate.`;
    if (theirs === 'soundproof' && SOUND_MOVES.has(chosen.name)) return `${named} blocks sound.`;
    if (theirs === 'bulletproof' && BALL_MOVES.has(chosen.name)) return `${named} blocks it.`;
    if (type === 'electric' && (theirs === 'volt-absorb')) return heal(1 / 4);
    if (type === 'water' && (theirs === 'water-absorb' || theirs === 'dry-skin')) return heal(1 / 4);
    if (type === 'ground' && theirs === 'earth-eater') return heal(1 / 4);
    if (type === 'electric' && theirs === 'lightning-rod') return `${named} drew it in! ${this.changeStat(defender, defenderIsPlayer, 4, 1, false)}`;
    if (type === 'water' && theirs === 'storm-drain') return `${named} drew it in! ${this.changeStat(defender, defenderIsPlayer, 4, 1, false)}`;
    if (type === 'electric' && theirs === 'motor-drive') return `${named} absorbed it! ${this.changeStat(defender, defenderIsPlayer, 6, 1, false)}`;
    if (type === 'grass' && theirs === 'sap-sipper') return `${named} absorbed it! ${this.changeStat(defender, defenderIsPlayer, 2, 1, false)}`;
    if (type === 'fire' && theirs === 'well-baked-body') return `${named} absorbed it! ${this.changeStat(defender, defenderIsPlayer, 3, 2, false)}`;
    if (type === 'fire' && theirs === 'flash-fire') {
      this.battle![defenderIsPlayer ? 'playerFlashFire' : 'wildFlashFire'] = true;
      return `${named} took the flames and powered up its Fire moves!`;
    }
    return null;
  }

  /** A move's priority, with Prankster (status moves), Gale Wings (Flying moves at full HP) and Triage (healing moves). */
  movePriority(mon: Pokemon, chosen: Move): number {
    const own = abilityOf(mon);
    let priority = chosen.priority;
    if (own === 'prankster' && chosen.damageClass === 'status') priority += 1;
    if (own === 'gale-wings' && chosen.type === 'flying' && mon.hp === maxHp(mon)) priority += 1;
    if (own === 'triage' && (chosen.healing > 0 || chosen.drain > 0 || chosen.name === 'rest')) priority += 3;
    return priority;
  }

  /** The main-series damage formula (Gen 5+), applied step by step with the games' rounding. */
  private attackDamage(attacker: Pokemon, defender: Pokemon, chosen: Move, player: boolean, power: number): number {
    const own = abilityOf(attacker), theirs = abilityOf(defender);
    const type = this.moveType(attacker, chosen);
    const effectiveness = chosen.id === 0 ? 1 : this.effectivenessOf(attacker, defender, type);
    const isCritical = effectiveness > 0 && Math.random() < this.criticalChance(attacker, defender, chosen, player);
    this.lastHit = { critical: isCritical, effectiveness };
    if (effectiveness === 0) return 0;
    const physical = chosen.damageClass === 'physical';
    // Unaware ignores the other side's stat changes.
    const attack = this.battleStat(attacker, physical ? 1 : 3, player, theirs === 'unaware' ? 'ignore' : isCritical ? 'attack' : null)
      * (physical && (own === 'huge-power' || own === 'pure-power') ? 2 : 1) * (physical && own === 'hustle' ? 1.5 : 1) * (own === 'water-bubble' && type === 'water' ? 2 : 1);
    const defense = this.battleStat(defender, physical ? 2 : 4, !player, own === 'unaware' ? 'ignore' : isCritical ? 'defense' : null)
      * (physical && theirs === 'marvel-scale' && defender.status ? 1.5 : 1) * (physical && theirs === 'fur-coat' ? 2 : 1);
    // Abilities that power up certain moves.
    let movePower = power;
    if (own === 'technician' && power <= 60) movePower *= 1.5;
    if (own === 'iron-fist' && chosen.name.includes('punch')) movePower *= 1.2;
    if (own === 'reckless' && (chosen.drain < 0 || chosen.name.includes('jump-kick'))) movePower *= 1.2;
    if (own === 'strong-jaw' && BITE_MOVES.has(chosen.name)) movePower *= 1.5;
    if (own === 'mega-launcher' && PULSE_MOVES.has(chosen.name)) movePower *= 1.5;
    if (own === 'sharpness' && SLICING_MOVES.has(chosen.name)) movePower *= 1.5;
    if (own === 'tough-claws' && physical) movePower *= 1.3;
    if (own === 'sheer-force' && hasSecondaryEffect(chosen)) movePower *= 1.3;
    if (chosen.type === 'normal' && type !== 'normal' && TYPE_SKINS[own]) movePower *= 1.2;
    if (own === 'normalize' && chosen.id !== 0) movePower *= 1.2;
    if ((own === 'steelworker' && type === 'steel') || (own === 'dragons-maw' && type === 'dragon') || (own === 'rocky-payload' && type === 'rock')) movePower *= 1.5;
    if (own === 'transistor' && type === 'electric') movePower *= 1.3;
    if (type === 'fire' && (player ? this.battle!.playerFlashFire : this.battle!.wildFlashFire)) movePower *= 1.5;
    let damage = Math.floor(Math.floor(Math.floor(2 * attacker.level / 5 + 2) * Math.floor(movePower) * attack / defense) / 50) + 2;
    if (isCritical) damage = Math.floor(damage * (own === 'sniper' ? 2.25 : 1.5));
    damage = Math.floor(damage * (85 + Math.floor(Math.random() * 16)) / 100);
    if (chosen.id !== 0 && species(attacker.speciesId).types.includes(type)) damage = Math.floor(damage * (own === 'adaptability' ? 2 : 1.5));
    damage = Math.floor(damage * effectiveness);
    if (physical && attacker.status === 'burn' && own !== 'guts') damage = Math.floor(damage / 2);
    // Abilities and held items.
    let modifier = 1;
    if (PINCH_TYPE[own] === type && attacker.hp <= maxHp(attacker) / 3) modifier *= 1.5;
    if (own === 'guts' && attacker.status && physical) modifier *= 1.5;
    if (own === 'tinted-lens' && effectiveness < 1) modifier *= 2;
    if (attacker.held && HELD_ITEMS[attacker.held].boosts === type) modifier *= 1.2;
    if (theirs === 'thick-fat' && (type === 'fire' || type === 'ice')) modifier *= 0.5;
    if ((theirs === 'solid-rock' || theirs === 'filter' || theirs === 'prism-armor') && effectiveness > 1) modifier *= 0.75;
    if ((theirs === 'multiscale' || theirs === 'shadow-shield') && defender.hp === maxHp(defender)) modifier *= 0.5;
    if (theirs === 'heatproof' && type === 'fire') modifier *= 0.5;
    if (theirs === 'water-bubble' && type === 'fire') modifier *= 0.5;
    if (theirs === 'dry-skin' && type === 'fire') modifier *= 1.25;
    if (theirs === 'fluffy') modifier *= (physical ? 0.5 : 1) * (type === 'fire' ? 2 : 1);
    if (theirs === 'ice-scales' && !physical) modifier *= 0.5;
    if (theirs === 'purifying-salt' && type === 'ghost') modifier *= 0.5;
    return Math.max(1, Math.floor(damage * modifier));
  }

  /**
   * Change a stat stage, with the abilities that get in the way or react: Clear Body and friends block drops from the foe,
   * Simple doubles changes, Contrary reverses them, and Defiant/Competitive sharply raise Attack/Sp. Atk when the foe lowers a stat.
   */
  private changeStat(mon: Pokemon, monIsPlayer: boolean, id: number, amount: number, byFoe: boolean, source = ''): string {
    const own = abilityOf(mon);
    const label = ['', 'HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed', 'accuracy', 'evasion'][id] ?? 'stat';
    if (own === 'contrary') amount = -amount;
    if (amount < 0 && byFoe) {
      if (own === 'clear-body' || own === 'white-smoke' || own === 'full-metal-body') return `${monName(mon)}'s ${abilityName(own)} stops its stats being lowered${source}.`;
      if ((own === 'hyper-cutter' && id === 2) || (own === 'big-pecks' && id === 3) || (own === 'keen-eye' && id === 7)) return `${monName(mon)}'s ${abilityName(own)} stops its ${label} being lowered.`;
    }
    if (own === 'simple') amount *= 2;
    const stages = this.stages(monIsPlayer);
    const old = stages[id] ?? 0;
    stages[id] = Math.max(-6, Math.min(6, old + amount));
    if (stages[id] === old) return `${monName(mon)}'s ${label} won't go any ${amount > 0 ? 'higher' : 'lower'}.`;
    let message = `${monName(mon)}'s ${label} ${amount >= 2 ? 'rose sharply' : amount > 0 ? 'rose' : amount <= -2 ? 'harshly fell' : 'fell'}${source}.`;
    if (amount < 0 && byFoe && (own === 'defiant' || own === 'competitive')) message += ' ' + this.changeStat(mon, monIsPlayer, own === 'defiant' ? 2 : 4, 2, false, ` thanks to ${abilityName(own)}`);
    return message;
  }

  private canAct(mon: Pokemon, player: boolean): string | null {
    if (mon.status === 'sleep') {
      if ((mon.statusTurns ?? 1) > 0) {
        mon.statusTurns = Math.max(0, (mon.statusTurns ?? 1) - (abilityOf(mon) === 'early-bird' ? 2 : 1));
        if (mon.statusTurns === 0 && abilityOf(mon) === 'early-bird') { mon.status = null; return null; }
        return `${monName(mon)} is asleep.`;
      }
      mon.status = null;
      return null;
    }
    if (mon.status === 'freeze') {
      if (Math.random() >= 0.2) return `${monName(mon)} is frozen solid.`;
      mon.status = null;
    }
    if (this.battle![player ? 'playerFlinch' : 'wildFlinch']) {
      this.battle![player ? 'playerFlinch' : 'wildFlinch'] = false;
      const steadfast = abilityOf(mon) === 'steadfast' ? ' ' + this.changeStat(mon, player, 6, 1, false, ' thanks to Steadfast') : '';
      return `${monName(mon)} flinched and couldn't move!${steadfast}`;
    }
    if (mon.status === 'paralysis' && Math.random() < 0.25) return `${monName(mon)} is paralyzed and cannot move.`;
    const key = player ? 'playerConfusion' : 'wildConfusion';
    if (this.battle![key] > 0) {
      this.battle![key]--;
      if (Math.random() < 1 / 3) {
        const base = Math.floor(Math.floor(Math.floor(2 * mon.level / 5 + 2) * 40 * this.battleStat(mon, 1, player) / this.battleStat(mon, 2, player)) / 50) + 2;
        mon.hp = Math.max(0, mon.hp - Math.max(1, Math.floor(base * (85 + Math.floor(Math.random() * 16)) / 100)));
        return `${monName(mon)} hurt itself in confusion.`;
      }
    }
    return null;
  }

  private inflictAilment(defender: Pokemon, ailment: string, defenderIsPlayer: boolean): string {
    const guard = abilityOf(defender);
    if (ailment === 'confusion') {
      const key = defenderIsPlayer ? 'playerConfusion' : 'wildConfusion';
      if (guard === 'own-tempo' || guard === 'oblivious') return `${monName(defender)}'s ${abilityName(guard)} keeps it from becoming confused.`;
      if (this.battle![key]) return '';
      this.battle![key] = 2 + Math.floor(Math.random() * 3);
      return `${monName(defender)} became confused.`;
    }
    if (!['burn', 'poison', 'paralysis', 'sleep', 'freeze'].includes(ailment) || defender.status) return '';
    const blockedBy = ({ sleep: ['insomnia', 'vital-spirit', 'sweet-veil'], paralysis: ['limber'], poison: ['immunity', 'pastel-veil'], burn: ['water-veil', 'water-bubble', 'thermal-exchange'], freeze: ['magma-armor'] } as Record<string, string[]>)[ailment] ?? [];
    if (blockedBy.includes(guard) || guard === 'purifying-salt' || guard === 'comatose') return `${monName(defender)}'s ${abilityName(guard)} protects it.`;
    const types = species(defender.speciesId).types;
    const corrosive = ailment === 'poison' && this.battle && abilityOf(defenderIsPlayer ? this.battle.wild : this.lead) === 'corrosion';
    if ((ailment === 'burn' && types.includes('fire')) || (ailment === 'poison' && !corrosive && (types.includes('poison') || types.includes('steel'))) || (ailment === 'freeze' && types.includes('ice')) || (ailment === 'paralysis' && types.includes('electric'))) return '';
    defender.status = ailment as Pokemon['status'];
    if (ailment === 'sleep') defender.statusTurns = 1 + Math.floor(Math.random() * 3);
    return `${monName(defender)} was ${ailment === 'sleep' ? 'put to sleep' : ailment === 'freeze' ? 'frozen' : ailment === 'paralysis' ? 'paralyzed' : ailment === 'poison' ? 'poisoned' : 'burned'}.`;
  }

  private useMove(attacker: Pokemon, defender: Pokemon, chosen: Move, player: boolean): string {
    const side = player ? 'player' : 'wild', foe = player ? 'wild' : 'player';
    if (this.battle![`${side}Recharge`]) { this.battle![`${side}Recharge`] = false; return `${monName(attacker)} must recharge!`; }
    const blocked = this.canAct(attacker, player);
    if (blocked) { this.battle![`${side}Charge`] = undefined; return blocked; }
    const name = `${monName(attacker)} used ${displayName(chosen.name)}`;
    // Two-turn moves: charge now, strike next turn (PP is only used on the first turn).
    const charged = this.battle![`${side}Charge`] === chosen.id;
    this.battle![`${side}Charge`] = undefined;
    if (chosen.id !== 0 && !charged) attacker.pp![chosen.id] = Math.max(0, attacker.pp![chosen.id] - (abilityOf(defender) === 'pressure' ? 2 : 1));
    if (CHARGE_MOVES[chosen.name] && !charged) {
      this.battle![`${side}Charge`] = chosen.id;
      return `${monName(attacker)} ${CHARGE_MOVES[chosen.name]}!`;
    }
    if (!PROTECT_MOVES.has(chosen.name)) this.battle![`${side}ProtectChain`] = 0;
    // A target that's flown up, dug down, dived or vanished can't be hit.
    const hiding = this.battle![`${foe}Charge`];
    if (hiding !== undefined && SEMI_INVULNERABLE.has(move(hiding).name) && chosen.target !== 7 && chosen.target !== 8 && chosen.damageClass !== 'status') return `${name}, but ${monName(defender)} avoided the attack.`;
    const own = abilityOf(attacker), theirs = abilityOf(defender);
    const type = this.moveType(attacker, chosen);
    const rawAccuracy = (theirs === 'unaware' ? 0 : this.stages(player)[7] ?? 0) - (own === 'unaware' ? 0 : this.stages(!player)[8] ?? 0);
    const accuracyStage = own === 'keen-eye' ? Math.max(0, rawAccuracy) : rawAccuracy;
    // Abilities that make the target immune to a type (some absorb it for a boost or healing).
    const atFoe = chosen.target !== 7 && chosen.target !== 8 && chosen.id !== 0;
    if (atFoe) {
      const immunity = this.abilityImmunity(attacker, defender, chosen, type, !player);
      if (immunity !== null) return `${name}, but ${immunity}`;
    }
    const accuracyFactor = (accuracyStage >= 0 ? (3 + accuracyStage) / 3 : 3 / (3 - accuracyStage)) * (own === 'compound-eyes' ? 1.3 : 1) * (own === 'hustle' && chosen.damageClass === 'physical' ? 0.8 : 1);
    const sureHit = own === 'no-guard' || theirs === 'no-guard';
    if (chosen.category === 'ohko') {
      if (defender.level > attacker.level || (!sureHit && Math.random() * 100 >= 30 + attacker.level - defender.level)) return `${name}, but missed.`;
    } else if (!sureHit && chosen.accuracy !== null && Math.random() * 100 >= chosen.accuracy * accuracyFactor) return `${name}, but missed.`;
    if ((player ? this.battle!.wildProtected : this.battle!.playerProtected) && chosen.target !== 7 && chosen.target !== 8) return `${name}, but ${monName(defender)} protected itself.`;
    if (chosen.name === 'thunder-wave' && species(defender.speciesId).types.includes('ground')) return `${name}, but it had no effect.`;
    if (chosen.id !== 0 && chosen.damageClass !== 'status' && this.effectivenessOf(attacker, defender, type) === 0) return `${name}, but it had no effect.`;
    if (theirs === 'wonder-guard' && chosen.id !== 0 && chosen.damageClass !== 'status' && this.effectivenessOf(attacker, defender, type) <= 1) return `${name}, but ${monName(defender)}'s Wonder Guard protects it.`;
    const selfKey = player ? 'player' : 'wild';
    if (chosen.name === 'rest') {
      if (attacker.hp === maxHp(attacker) && !attacker.status) return `${name}, but it failed.`;
      attacker.hp = maxHp(attacker);
      attacker.status = 'sleep';
      attacker.statusTurns = 2;
      return `${name}. ${monName(attacker)} slept and restored its HP.`;
    }
    if (chosen.name === 'focus-energy') { this.battle![`${selfKey}CritBoost`] = true; return `${name}. Critical hits became more likely.`; }
    if (PROTECT_MOVES.has(chosen.name)) {
      // Each Protect in a row is a third as likely to work.
      const chain = this.battle![`${selfKey}ProtectChain`] ?? 0;
      if (Math.random() >= 1 / 3 ** chain) { this.battle![`${selfKey}ProtectChain`] = 0; return `${name}, but it failed.`; }
      this.battle![`${selfKey}ProtectChain`] = chain + 1;
      this.battle![`${selfKey}Protected`] = true;
      return `${name}. ${monName(attacker)} protected itself.`;
    }
    if (chosen.name === 'aqua-ring') { this.battle![`${selfKey}AquaRing`] = true; return `${name}. A veil of water surrounded ${monName(attacker)}.`; }
    if (chosen.name === 'wish') { this.battle![`${selfKey}Wish`] = 2; return `${name}. A wish was made.`; }
    if (chosen.name === 'belly-drum') {
      const cost = Math.floor(maxHp(attacker) / 2);
      if (attacker.hp <= cost) return `${name}, but it failed.`;
      attacker.hp -= cost;
      this.stages(player)[2] = 6;
      return `${name}. Attack was maximized at the cost of ${cost} HP.`;
    }
    if (chosen.name === 'pain-split') {
      const average = Math.floor((attacker.hp + defender.hp) / 2);
      attacker.hp = Math.min(maxHp(attacker), average);
      defender.hp = Math.min(maxHp(defender), average);
      return `${name}. Both Pokémon shared their pain.`;
    }
    let damage = 0;
    const startHp = defender.hp;
    const power = this.variablePower(attacker, defender, chosen, player);
    if (chosen.category === 'ohko') damage = defender.level > attacker.level || abilityOf(defender) === 'sturdy' ? 0 : defender.hp;
    else if (power > 0 && chosen.damageClass !== 'status') {
      const hits = own === 'skill-link' ? chosen.maxHits : chosen.minHits + Math.floor(Math.random() * (chosen.maxHits - chosen.minHits + 1));
      for (let i = 0; i < hits && defender.hp > 0; i++) {
        const hit = this.attackDamage(attacker, defender, chosen, player, power);
        const dealt = Math.min(defender.hp, hit);
        defender.hp -= dealt;
        damage += dealt;
      }
    } else if (chosen.damageClass !== 'status') {
      const fixed = ['sonic-boom', 'dragon-rage'].includes(chosen.name) ? (chosen.name === 'sonic-boom' ? 20 : 40)
        : ['night-shade', 'seismic-toss'].includes(chosen.name) ? attacker.level
          : ['super-fang', 'natures-madness'].includes(chosen.name) ? Math.max(1, Math.floor(defender.hp / 2))
            : chosen.name === 'endeavor' ? Math.max(0, defender.hp - attacker.hp)
              : chosen.name === 'final-gambit' ? attacker.hp
                : ['counter', 'mirror-coat', 'metal-burst'].includes(chosen.name) ? (() => {
                  const received = player ? this.battle!.lastPlayerDamage : this.battle!.lastWildDamage;
                  const receivedClass = player ? this.battle!.lastPlayerDamageClass : this.battle!.lastWildDamageClass;
                  return chosen.name === 'metal-burst' || receivedClass === (chosen.name === 'counter' ? 'physical' : 'special') ? Math.floor(received * (chosen.name === 'metal-burst' ? 1.5 : 2)) : 0;
                })() : 0;
      damage = Math.min(defender.hp, fixed);
      defender.hp -= damage;
    }
    // (Regular hits already came off HP one at a time above; only one-hit KOs need taking off here.)
    if (chosen.category === 'ohko') defender.hp = Math.max(0, defender.hp - damage);
    const holdOn: string[] = [];
    // Sturdy and the Focus Sash: hang on from full HP.
    if (defender.hp === 0 && startHp === maxHp(defender) && startHp > 1) {
      if (theirs === 'sturdy') { defender.hp = 1; damage = Math.max(0, damage - 1); holdOn.push(`${monName(defender)} endured the hit with Sturdy!`); }
      else if (defender.held === 'focus-sash') { defender.hp = 1; damage = Math.max(0, damage - 1); defender.held = null; holdOn.push(`${monName(defender)} hung on using its Focus Sash!`); }
    }
    if (chosen.name === 'final-gambit' && damage > 0) attacker.hp = 0;
    if (SELF_KO_MOVES.has(chosen.name)) { attacker.hp = 0; holdOn.push(`${monName(attacker)} fainted from the blast.`); }
    if (RECHARGE_MOVES.has(chosen.name) && damage > 0) this.battle![`${selfKey}Recharge`] = true;
    // Contact abilities hit back at physical attackers (physical moves stand in for contact moves).
    if (damage > 0 && chosen.damageClass === 'physical' && attacker.hp > 0) {
      const attackerTypes = species(attacker.speciesId).types;
      const give = (ailment: string, label: string) => { const text = this.inflictAilment(attacker, ailment, player); if (text && !text.includes('protects')) holdOn.push(`${text.replace(/\.$/, '')} by ${label}!`); };
      if (theirs === 'static' && !attacker.status && Math.random() < 0.3) give('paralysis', 'Static');
      if (theirs === 'poison-point' && !attacker.status && Math.random() < 0.3) give('poison', 'Poison Point');
      if (theirs === 'flame-body' && !attacker.status && Math.random() < 0.3) give('burn', 'Flame Body');
      if (theirs === 'effect-spore' && !attacker.status && !attackerTypes.includes('grass') && Math.random() < 0.3) give(['sleep', 'paralysis', 'poison'][Math.floor(Math.random() * 3)], 'Effect Spore');
      if ((theirs === 'rough-skin' || theirs === 'iron-barbs') && own !== 'magic-guard') { const hurt = Math.min(attacker.hp, Math.max(1, Math.floor(maxHp(attacker) / 8))); attacker.hp -= hurt; holdOn.push(`${monName(attacker)} was hurt by ${abilityName(theirs)}.`); }
      if (theirs === 'cute-charm' && Math.random() < 0.3 && !this.battle![player ? 'playerConfusion' : 'wildConfusion']) { this.battle![player ? 'playerConfusion' : 'wildConfusion'] = 2 + Math.floor(Math.random() * 2); holdOn.push(`${monName(attacker)} became confused by Cute Charm!`); }
      if (theirs === 'gooey' || theirs === 'tangling-hair') holdOn.push(this.changeStat(attacker, player, 6, -1, true, ` from ${abilityName(theirs)}`));
      if (own === 'poison-touch' && !defender.status && defender.hp > 0 && Math.random() < 0.3) { const text = this.inflictAilment(defender, 'poison', !player); if (text) holdOn.push(`${text} (Poison Touch)`); }
    }
    // Abilities that react to being hit.
    if (damage > 0 && defender.hp > 0) {
      if (theirs === 'justified' && type === 'dark') holdOn.push(this.changeStat(defender, !player, 2, 1, false, ' thanks to Justified'));
      if (theirs === 'rattled' && ['bug', 'ghost', 'dark'].includes(type)) holdOn.push(this.changeStat(defender, !player, 6, 1, false, ' thanks to Rattled'));
      if (theirs === 'stamina') holdOn.push(this.changeStat(defender, !player, 3, 1, false, ' thanks to Stamina'));
      if (theirs === 'water-compaction' && type === 'water') holdOn.push(this.changeStat(defender, !player, 3, 2, false, ' thanks to Water Compaction'));
      if (theirs === 'steam-engine' && (type === 'water' || type === 'fire')) holdOn.push(this.changeStat(defender, !player, 6, 6, false, ' thanks to Steam Engine'));
      if (theirs === 'thermal-exchange' && type === 'fire') holdOn.push(this.changeStat(defender, !player, 2, 1, false, ' thanks to Thermal Exchange'));
      if (theirs === 'weak-armor' && chosen.damageClass === 'physical') holdOn.push(this.changeStat(defender, !player, 3, -1, false, ' from Weak Armor'), this.changeStat(defender, !player, 6, 2, false, ' from Weak Armor'));
      if (theirs === 'anger-point' && this.lastHit.critical && chosen.category !== 'ohko') { this.stages(!player)[2] = 6; holdOn.push(`${monName(defender)}'s Anger Point maxed its Attack!`); }
    }
    // Moxie and friends: a knockout fires the user up.
    if (damage > 0 && defender.hp === 0 && attacker.hp > 0) {
      if (own === 'moxie' || own === 'chilling-neigh') holdOn.push(this.changeStat(attacker, player, 2, 1, false, ` thanks to ${abilityName(own)}`));
      if (own === 'grim-neigh') holdOn.push(this.changeStat(attacker, player, 4, 1, false, ' thanks to Grim Neigh'));
    }
    // Flinching: only works if the user moved first (cleared at the end of the turn).
    const secondaries = own !== 'sheer-force' && theirs !== 'shield-dust';
    const flinchChance = (chosen.flinchChance || (own === 'stench' && chosen.damageClass !== 'status' ? 10 : 0)) * (own === 'serene-grace' ? 2 : 1);
    if (damage > 0 && defender.hp > 0 && secondaries && flinchChance > 0 && theirs !== 'inner-focus' && Math.random() * 100 < flinchChance) this.battle![player ? 'wildFlinch' : 'playerFlinch'] = true;
    // Oran Berry: a quick snack at half HP.
    if (defender.hp > 0 && defender.held === 'oran-berry' && defender.hp <= maxHp(defender) / 2) {
      const healed = Math.min(maxHp(defender) - defender.hp, Math.max(1, Math.floor(maxHp(defender) / 4)));
      defender.hp += healed;
      defender.held = null;
      holdOn.push(`${monName(defender)} ate its Oran Berry and recovered ${healed} HP.`);
    }
    if (damage > 0) {
      if (player) { this.battle!.lastWildDamage = damage; this.battle!.lastWildDamageClass = chosen.damageClass; }
      else { this.battle!.lastPlayerDamage = damage; this.battle!.lastPlayerDamageClass = chosen.damageClass; }
    }
    const messages: string[] = [];
    if (damage > 0 && chosen.category !== 'ohko' && power > 0) {
      if (this.lastHit.critical) messages.push('A critical hit!');
      if (this.lastHit.effectiveness > 1) messages.push('It\'s super effective!');
      else if (this.lastHit.effectiveness < 1) messages.push('It\'s not very effective…');
    }
    if (chosen.category === 'ohko' && damage > 0) messages.push('It\'s a one-hit KO!');
    if (damage > 0) messages.push(`${damage} damage.`);
    if (chosen.healing > 0) {
      const healed = Math.min(maxHp(attacker) - attacker.hp, Math.max(1, Math.floor(maxHp(attacker) * chosen.healing / 100)));
      if (healed > 0) { attacker.hp += healed; messages.push(`Restored ${healed} HP.`); }
    }
    if (chosen.drain > 0 && damage > 0) {
      const healed = Math.min(maxHp(attacker) - attacker.hp, Math.max(1, Math.floor(damage * chosen.drain / 100)));
      attacker.hp += healed;
      if (healed) messages.push(`Recovered ${healed} HP.`);
    }
    if (chosen.drain < 0 && damage > 0 && own !== 'magic-guard' && (own !== 'rock-head' || chosen.id === 0)) {
      const recoil = chosen.id === 0 ? Math.max(1, Math.floor(maxHp(attacker) / 4)) : Math.max(1, Math.floor(damage * -chosen.drain / 100));
      attacker.hp = Math.max(0, attacker.hp - recoil);
      messages.push(`Took ${recoil} recoil damage.`);
    }
    const effectTargetIsPlayer = chosen.target === 7 || chosen.target === 8 || chosen.category === 'damage-raise' ? player : !player;
    const effectTarget = effectTargetIsPlayer === player ? attacker : defender;
    const grace = own === 'serene-grace' ? 2 : 1;
    const effectChance = chosen.damageClass === 'status' || chosen.category === 'damage-raise' ? 100 : (chosen.statChance || chosen.effectChance) * grace;
    // Sheer Force drops added effects for power; Shield Dust blocks them on the target.
    const blockedSecondary = chosen.damageClass !== 'status' && (own === 'sheer-force' || (theirs === 'shield-dust' && effectTarget === defender));
    if (chosen.statChanges.length && !blockedSecondary && (chosen.damageClass === 'status' || Math.random() * 100 < effectChance)) {
      for (const [id, amount] of chosen.statChanges) messages.push(this.changeStat(effectTarget, effectTargetIsPlayer, id, amount, effectTarget !== attacker));
    }
    const ailmentChance = chosen.damageClass === 'status' ? 100 : (chosen.ailmentChance || chosen.effectChance) * grace;
    if (chosen.ailment !== 'none' && !blockedSecondary && (chosen.damageClass === 'status' || damage > 0) && Math.random() * 100 < ailmentChance) {
      let message = '';
      if (chosen.ailment === 'leech-seed') {
        const key = effectTargetIsPlayer ? 'playerSeeded' : 'wildSeeded';
        if (!species(effectTarget.speciesId).types.includes('grass') && !this.battle![key]) {
          this.battle![key] = true;
          message = `${monName(effectTarget)} was seeded.`;
        }
      } else {
        const before = effectTarget.status;
        message = this.inflictAilment(effectTarget, chosen.ailment, effectTargetIsPlayer);
        // Synchronize passes burns, paralysis and poison back to whoever caused them.
        if (!before && effectTarget.status && effectTarget !== attacker && abilityOf(effectTarget) === 'synchronize' && ['burn', 'paralysis', 'poison'].includes(effectTarget.status) && !attacker.status) {
          const back = this.inflictAilment(attacker, effectTarget.status, player);
          if (back && !back.includes('protects')) message += ` ${monName(effectTarget)}'s Synchronize: ${back}`;
        }
      }
      if (message) messages.push(message);
    }
    messages.push(...holdOn);
    if (!messages.length) messages.push(chosen.category === 'force-switch' ? 'The wild Pokémon stayed to fight.' : 'It had no effect.');
    return `${name}. ${messages.join(' ')}`;
  }

  /** Rough damage a move would do (average roll, no critical) — for the trainer AI. */
  private estimateDamage(attacker: Pokemon, defender: Pokemon, chosen: Move, player: boolean): number {
    const type = this.moveType(attacker, chosen);
    const effectiveness = this.effectivenessOf(attacker, defender, type);
    if (effectiveness === 0 || chosen.damageClass === 'status') return 0;
    if (ABSORBS[abilityOf(defender)] === type || (abilityOf(defender) === 'wonder-guard' && effectiveness <= 1)) return 0;
    if (chosen.category === 'ohko') return defender.level > attacker.level ? 0 : defender.hp * (30 + attacker.level - defender.level) / 100;
    const power = this.variablePower(attacker, defender, chosen, player);
    if (!power) return 0;
    const physical = chosen.damageClass === 'physical';
    const base = Math.floor(Math.floor(Math.floor(2 * attacker.level / 5 + 2) * power * this.battleStat(attacker, physical ? 1 : 3, player) / this.battleStat(defender, physical ? 2 : 4, !player)) / 50) + 2;
    const stab = species(attacker.speciesId).types.includes(type) ? (abilityOf(attacker) === 'adaptability' ? 2 : 1.5) : 1;
    const hits = (chosen.minHits + chosen.maxHits) / 2;
    const slow = CHARGE_MOVES[chosen.name] || RECHARGE_MOVES.has(chosen.name) ? 0.55 : 1;
    return base * 0.925 * stab * effectiveness * hits * slow * ((chosen.accuracy ?? 100) / 100);
  }

  /**
   * Wild Pokémon pick moves at random. Trainers think: they go for a knockout, favour super-effective
   * and same-type moves, avoid moves that can't work, and use a status move now and then.
   */
  private chooseEnemyMove(): Move {
    const attacker = this.battle!.wild, defender = this.lead;
    const available = this.movesFor(attacker).filter((entry) => this.ppFor(attacker, entry) > 0);
    if (!available.length) return move(0);
    if (!this.battle!.trainer) return available[Math.floor(Math.random() * available.length)];
    const leader = this.battle!.trainer.kind === 'gym-leader';
    const scored = available.map((entry) => {
      let score: number;
      if (entry.damageClass === 'status') {
        const ailment = entry.ailment !== 'none' && entry.ailment !== 'confusion' && entry.ailment !== 'leech-seed';
        const types = species(defender.speciesId).types;
        const immune = (entry.ailment === 'burn' && types.includes('fire')) || (entry.ailment === 'poison' && (types.includes('poison') || types.includes('steel'))) || (entry.ailment === 'paralysis' && (types.includes('electric') || (entry.name === 'thunder-wave' && types.includes('ground'))));
        if (ailment) score = defender.status || immune ? 0 : defender.hp / maxHp(defender) * 45;
        else if (entry.healing > 0 || entry.name === 'rest') score = attacker.hp < maxHp(attacker) / 2 ? 60 : 0;
        else if (entry.statChanges.length) {
          const self = entry.target === 7 || entry.target === 8;
          const stages = this.stages(!self);
          const maxed = entry.statChanges.every(([id, amount]) => Math.abs((stages[id] ?? 0) + amount) > 6 || (amount > 0 ? (stages[id] ?? 0) >= 2 : (stages[id] ?? 0) <= -2));
          score = maxed ? 0 : attacker.hp / maxHp(attacker) * 30;
        } else score = 15;
      } else {
        const damage = this.estimateDamage(attacker, defender, entry, false);
        score = damage / Math.max(1, defender.hp) * 100;
        if (damage >= defender.hp) score += 100 + entry.priority * 20;
        if (SELF_KO_MOVES.has(entry.name)) score = attacker.hp < maxHp(attacker) / 4 ? score : score * 0.2;
      }
      return { entry, score: score * (leader ? 0.95 + Math.random() * 0.1 : 0.8 + Math.random() * 0.4) };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored[0].score > 0 ? scored[0].entry : available[Math.floor(Math.random() * available.length)];
  }

  private enemyTurn(chosenMove?: Move): string {
    if (!this.battle) return '';
    const defender = this.lead;
    const attacker = this.battle.wild;
    const charging = this.battle.wildCharge;
    const chosen = charging !== undefined ? move(charging) : chosenMove ?? this.chooseEnemyMove();
    const log = this.useMove(attacker, defender, chosen, false);
    // Both down (e.g. Explosion): if that was your last Pokémon, you black out.
    if (attacker.hp === 0 && defender.hp === 0 && !this.data.party.some((mon) => mon.hp > 0)) return this.playerFaint(defender, log);
    if (attacker.hp === 0) return this.wildFaint(defender, attacker, log);
    if (defender.hp === 0) return this.playerFaint(defender, log);
    return log;
  }

  private playerFaint(defender: Pokemon, log: string): string {
    if (!this.battle) return log;
    this.battle.playerStages = {};
    this.battle.playerConfusion = 0;
    this.battle.playerSeeded = false;
    this.battle.playerCharge = undefined; this.battle.playerRecharge = false; this.battle.playerProtectChain = 0;
    if (this.data.party.some((mon) => mon.hp > 0)) return `${log} ${monName(defender)} fainted! ${monName(this.lead)} stepped in.${this.entered(this.lead, true)}`;
    // With a tent pitched, you come round inside it instead of back at the start.
    const camp = this.data.camp;
    if (camp) {
      this.heal();
      for (const mon of this.data.party) mon.hp = Math.max(1, Math.ceil(maxHp(mon) / 2));
      this.data.x = camp.x;
      this.data.z = camp.z;
      this.data.inside = { x: Math.round(camp.x), z: Math.round(camp.z), px: 0, pz: 1.95, tent: true };
      this.battle = null;
      return `${log} Your party fainted. You hurried back to your tent, and your Pokémon came round with half their HP.`;
    }
    // Otherwise you're rushed to the last Pokémon Centre you used (Firstfield if you haven't used one yet).
    this.heal();
    this.battle = null;
    const centre = this.data.lastCentre?.seed === this.data.seed ? this.data.lastCentre : null;
    if (centre) {
      this.data.x = centre.doorX;
      this.data.z = centre.doorZ;
      this.data.heading = Math.PI;
      this.data.inside = { x: centre.x, z: centre.z, px: 0, pz: 0.6 };
      return `${log} Your party fainted… You hurried to the Pokémon Centre in ${centre.name}, where your Pokémon were nursed back to health.`;
    }
    this.data.inside = undefined;
    this.data.x = 1.5;
    this.data.z = 1.5;
    return `${log} Your party fainted. You recovered at Firstfield.`;
  }

  private wildFaint(attacker: Pokemon, defender: Pokemon, log: string): string {
    const trainer = this.battle?.trainer;
    if (trainer) return this.trainerMonFaint(attacker, defender, log, trainer);
    // A beaten legendary flees, and returns the next day.
    const legend = this.battle?.legend;
    if (legend) (this.data.legends ??= {})[`${this.data.seed}|${legend}`] = Math.floor((this.data.time ?? 0) / 24) + 1;
    const xpGain = experienceFor(defender, attacker, false);
    const moneyGain = 30 + defender.level * 5;
    const oldLevel = attacker.level;
    gainEffort(attacker, defender);
    this.knownMoves(attacker);
    applyExperience(attacker, xpGain);
    const learned = this.learnNewMoves(attacker, oldLevel);
    this.data.money += moneyGain;
    this.battle = null;
    const readyToEvolve = attacker.level > oldLevel && this.evolutionOptions(attacker).some((entry) => entry.evolution?.trigger !== 'use-item' && entry.evolution?.trigger !== 'trade');
    const found = this.afterBattleAbilities();
    return `${log} ${legend ? `${monName(defender)} fled! It might return tomorrow.` : `Wild ${monName(defender)} fainted.`} Gained ${xpGain} XP and ₽${moneyGain}${attacker.level > oldLevel ? `, and reached level ${attacker.level}` : ''}${readyToEvolve ? '. Ready to evolve in Party' : ''}.${learned}${found}`;
  }

  /** After a wild battle: Natural Cure heals status, and Pickup sometimes finds an item. */
  private afterBattleAbilities(): string {
    let log = '';
    for (const mon of this.data.party) {
      if (mon.hp <= 0) continue;
      const own = abilityOf(mon);
      if (own === 'natural-cure' && mon.status) mon.status = null;
      if (own === 'pickup' && Math.random() < 0.1) {
        const roll = Math.random();
        if (roll < 0.35) { this.data.potions++; log += ` ${monName(mon)} picked up a Potion!`; }
        else if (roll < 0.65) { this.data.balls++; log += ` ${monName(mon)} picked up a Poké Ball!`; }
        else if (roll < 0.9) { this.data.berries = (this.data.berries ?? 0) + 1; log += ` ${monName(mon)} picked up a Berry!`; }
        else { this.data.greatBalls++; log += ` ${monName(mon)} picked up a Great Ball!`; }
      }
    }
    return log;
  }

  /** XP for beating one of a trainer's Pokémon (a bit more than wild ones). */
  private award(attacker: Pokemon, defender: Pokemon): { xp: number; levelled: boolean; learned: string } {
    const xp = experienceFor(defender, attacker, true);
    gainEffort(attacker, defender);
    const oldLevel = attacker.level;
    this.knownMoves(attacker);
    const levelled = applyExperience(attacker, xp);
    return { xp, levelled, learned: this.learnNewMoves(attacker, oldLevel) };
  }

  /** The moves a party Pokémon knows, fixing them in place the first time (so new ones can be learned or refused). */
  knownMoves(mon: Pokemon, level = mon.level): number[] {
    if (!mon.moves?.length) mon.moves = availableMoves(mon.speciesId, level).filter((entry) => entry.id > 0).map((entry) => entry.id);
    return mon.moves;
  }

  /**
   * Moves learned on reaching new levels (or on evolving). With a free slot the move is learned straight away;
   * otherwise it waits in pendingMoves for you to pick a move to forget, or to skip it.
   */
  learnNewMoves(mon: Pokemon, fromLevel: number, evolved = false): string {
    const known = this.knownMoves(mon, fromLevel);
    const pending = (this.data.pendingMoves ??= []);
    const learnset = species(mon.speciesId).learnset;
    const fresh = [...new Set(learnset.filter(([level]) => (evolved ? level === 0 || level === mon.level : level > fromLevel && level <= mon.level)).map(([, id]) => id))]
      .filter((id) => !known.includes(id) && !pending.some((entry) => entry.uid === mon.uid && entry.moveId === id));
    let log = '';
    for (const id of fresh) {
      if (known.length < 4) {
        known.push(id);
        mon.pp ??= {};
        mon.pp[id] = move(id).pp;
        log += ` ${monName(mon)} learned ${displayName(move(id).name)}!`;
      } else {
        pending.push({ uid: mon.uid, moveId: id });
        log += ` ${monName(mon)} wants to learn ${displayName(move(id).name)}!`;
      }
    }
    return log;
  }

  /** Answer a pending move: forget `forgetId` to learn it, or pass null to give it up. */
  resolveMove(uid: string, moveId: number, forgetId: number | null): string {
    const pending = this.data.pendingMoves ?? [];
    const index = pending.findIndex((entry) => entry.uid === uid && entry.moveId === moveId);
    if (index < 0) return '';
    pending.splice(index, 1);
    const mon = [...this.data.party, ...this.data.storage].find((entry) => entry.uid === uid);
    if (!mon) return '';
    const name = displayName(move(moveId).name);
    if (forgetId === null) return `${monName(mon)} did not learn ${name}.`;
    const known = this.knownMoves(mon);
    const slot = known.indexOf(forgetId);
    if (slot < 0) return '';
    known[slot] = moveId;
    mon.pp ??= {};
    delete mon.pp[forgetId];
    mon.pp[moveId] = move(moveId).pp;
    return `1, 2 and… Poof! ${monName(mon)} forgot ${displayName(move(forgetId).name)} and learned ${name}!`;
  }

  private trainerMonFaint(attacker: Pokemon, defender: Pokemon, log: string, trainer: NonNullable<Battle['trainer']>): string {
    const { xp, levelled, learned } = this.award(attacker, defender);
    log += ` ${trainer.name}'s ${monName(defender)} fainted. ${monName(attacker)} gained ${xp} XP${levelled ? ` and reached level ${attacker.level}` : ''}.${learned}`;
    const next = trainer.party[trainer.index + 1];
    if (next && this.battle) {
      trainer.index++;
      const b = this.battle;
      b.wild = next;
      b.wildStages = {}; b.wildCharge = undefined; b.wildRecharge = false; b.wildProtectChain = 0; b.wildConfusion = 0; b.wildSeeded = false; b.wildProtected = false; b.wildCritBoost = false; b.wildAquaRing = false; b.wildWish = 0;
      if (!this.data.seen.includes(next.speciesId)) this.data.seen.push(next.speciesId);
      log += ` ${trainer.name} sent out ${monName(next)}!${this.entered(next, false)}`;
      b.log = log;
      return log;
    }
    // Won the battle. Each badge you hold adds 10% to the prize.
    const prize = Math.round(trainer.prize * (1 + 0.1 * this.badgeCount));
    this.data.money += prize;
    if (!this.beat(trainer.key)) (this.data.beaten ??= []).push(`${this.data.seed}|${trainer.key}`);
    let badge = '';
    if (trainer.badge && !(this.data.badges ?? []).some((b) => b.id === trainer.badge!.id && b.seed === this.data.seed)) {
      (this.data.badges ??= []).push({ ...trainer.badge, seed: this.data.seed });
      const gift = boosterFor(trainer.badge.type);
      this.addHeld(gift);
      badge = ` You received the ${trainer.badge.name}! ${trainer.name} also gave you a ${HELD_ITEMS[gift].name}.`;
    }
    this.battle = null;
    const ready = this.evolutionOptions(attacker).some((entry) => entry.evolution?.trigger !== 'use-item' && entry.evolution?.trigger !== 'trade') && levelled;
    return `${log} You defeated ${trainer.title} ${trainer.name}! "${trainer.defeat}" ${prize ? `You got ₽${prize.toLocaleString()}.` : ''}${badge}${ready ? ' Someone\'s ready to evolve in Party.' : ''}`;
  }

  private endTurn(log: string): string {
    if (!this.battle) return log;
    const wild = this.battle.wild;
    const lead = this.lead;
    for (const mon of [lead, wild]) {
      if (mon.hp <= 0 || (mon.status !== 'burn' && mon.status !== 'poison') || abilityOf(mon) === 'magic-guard') continue;
      if (mon.status === 'poison' && abilityOf(mon) === 'poison-heal') {
        const healed = Math.min(maxHp(mon) - mon.hp, Math.max(1, Math.floor(maxHp(mon) / 8)));
        mon.hp += healed;
        if (healed) log += ` ${monName(mon)} restored ${healed} HP with Poison Heal.`;
        continue;
      }
      const damage = Math.min(mon.hp, Math.max(1, Math.floor(maxHp(mon) / (mon.status === 'burn' ? 16 : 8))));
      mon.hp -= damage;
      log += ` ${monName(mon)} took ${damage} ${mon.status} damage.`;
      if (wild.hp === 0) return this.wildFaint(lead, wild, log);
      if (lead.hp === 0) return this.playerFaint(lead, log);
    }
    for (const [mon, receiver, seeded] of [[lead, wild, this.battle.playerSeeded], [wild, lead, this.battle.wildSeeded]] as const) {
      if (!seeded || mon.hp <= 0 || abilityOf(mon) === 'magic-guard') continue;
      const damage = Math.min(mon.hp, Math.max(1, Math.floor(maxHp(mon) / 8)));
      mon.hp -= damage;
      receiver.hp = Math.min(maxHp(receiver), receiver.hp + damage);
      log += ` Leech Seed drained ${damage} HP from ${monName(mon)}.`;
      if (wild.hp === 0) return this.wildFaint(lead, wild, log);
      if (lead.hp === 0) return this.playerFaint(lead, log);
    }
    for (const [mon, side] of [[lead, 'player'], [wild, 'wild']] as const) {
      if (mon.hp <= 0) continue;
      if (mon.held === 'leftovers' && mon.hp < maxHp(mon)) {
        const healed = Math.min(maxHp(mon) - mon.hp, Math.max(1, Math.floor(maxHp(mon) / 16)));
        mon.hp += healed;
        log += ` ${monName(mon)} restored a little HP with its Leftovers.`;
      }
      if (this.battle[`${side}AquaRing`]) {
        const healed = Math.min(maxHp(mon) - mon.hp, Math.max(1, Math.floor(maxHp(mon) / 16)));
        mon.hp += healed;
        if (healed) log += ` ${monName(mon)} recovered ${healed} HP from Aqua Ring.`;
      }
      if (this.battle[`${side}Wish`] > 0 && --this.battle[`${side}Wish`] === 0) {
        const healed = Math.min(maxHp(mon) - mon.hp, Math.max(1, Math.floor(maxHp(mon) / 2)));
        mon.hp += healed;
        if (healed) log += ` ${monName(mon)}'s wish restored ${healed} HP.`;
      }
    }
    for (const [mon, isPlayer] of [[lead, true], [wild, false]] as const) {
      if (mon.hp <= 0) continue;
      const own = abilityOf(mon);
      if (own === 'speed-boost') log += ' ' + this.changeStat(mon, isPlayer, 6, 1, false, ' thanks to Speed Boost');
      if (own === 'shed-skin' && mon.status && Math.random() < 0.3) { log += ` ${monName(mon)} shed its skin and was cured!`; mon.status = null; }
    }
    this.battle.playerFlinch = false;
    this.battle.wildFlinch = false;
    this.battle.playerProtected = false;
    this.battle.wildProtected = false;
    this.battle.lastPlayerDamage = 0;
    this.battle.lastWildDamage = 0;
    this.battle.lastPlayerDamageClass = null;
    this.battle.lastWildDamageClass = null;
    return log;
  }

  /**
   * Conditions that change who turns up: weather, the hour, and special places.
   * Returns the types that are favoured right now (for the HUD) — see encounterMood().
   */
  beginEncounter(rx: number, rz: number, habitat: 'grass' | 'water', biome: Biome = 'grassland', night = false, conditions: EncounterConditions = {}): boolean {
    if (this.battle || !this.data.party.length) return false;
    const highestLevel = this.levelBasis;
    const highestWildLevel = wildLevelRange(highestLevel)[1];
    const regionalIds = new Set(encounterPool(rx, rz, habitat).map((entry) => entry.id));
    const pool = availableEncounterPool(rx, rz, habitat, highestWildLevel);
    const tracked = this.data.tracker ? this.data.trackedSpeciesId : null;
    const trackedHome = tracked ? this.trackedRegion(tracked) : null;
    const trackingHere = tracked !== null && (this.wildStartersUnlocked || !isStarterFamily(tracked)) && trackedHome?.[0] === rx && trackedHome?.[1] === rz && livesIn(tracked, habitat) && minimumWildLevel(species(tracked)) <= highestWildLevel;
    if (trackingHere && !pool.some((entry) => entry.id === tracked)) pool.push(species(tracked));
    // Visitors drawn in by the conditions. They can wander out of their usual habitat (Water types come ashore in the rain).
    const visitorsOf = (types: string[], count: number, salt: number, rareOnly = false) => {
      const eligible = RELEASED_SPECIES.filter((entry) => entry.types.some((t) => types.includes(t)) && livesIn(entry.id, habitat) && !entry.legendary && !entry.mythical && !entry.provisional && minimumWildLevel(entry) <= highestWildLevel && (!rareOnly || ['rare', 'very rare'].includes(rarityOf(entry))));
      // Everyday visitors are the common kinds (rare ones have their own dawn visits).
      const everyday = rareOnly ? eligible : eligible.filter((entry) => !['rare', 'very rare'].includes(rarityOf(entry)));
      const list = everyday.length ? everyday : eligible;
      const out: Species[] = [];
      for (let i = 0; out.length < count && i < count * 4 && list.length; i++) {
        const pick = list[Math.abs(rx * 73 + rz * 151 + i * 37 + salt) % list.length];
        if (!out.includes(pick)) out.push(pick);
      }
      return out;
    };
    const mood = encounterMood(conditions, night);
    // Haunted churchyards after dark: nothing but ghosts.
    if (conditions.place === 'churchyard' && night) {
      const ghosts = visitorsOf(['ghost'], 4, 11);
      if (ghosts.length) { pool.length = 0; pool.push(...ghosts); }
    }
    // Caves and ruins have their own residents entirely.
    if (conditions.place === 'cave' || conditions.place === 'ruins') {
      const locals = mood.types.flatMap((type, i) => visitorsOf([type], 2, 211 + i * 7));
      if (locals.length) { pool.length = 0; pool.push(...locals.filter((entry, i) => locals.indexOf(entry) === i)); }
    }
    for (const [i, type] of mood.types.entries()) for (const visitor of visitorsOf([type], 2, 97 + i * 13)) if (!pool.some((entry) => entry.id === visitor.id)) pool.push(visitor);
    if (mood.rareVisitors) for (const visitor of visitorsOf(['normal', 'fairy', 'psychic', 'dragon', 'flying', 'grass', 'water', 'fire', 'electric'], 2, Math.floor((this.data.time ?? 0) / 24), true)) if (!pool.some((entry) => entry.id === visitor.id)) pool.push(visitor);
    if (night && !['churchyard', 'cave', 'ruins'].includes(conditions.place ?? '')) {
      // A couple of nocturnal visitors join each area after dark.
      const visitors = RELEASED_SPECIES.filter((entry) => isNocturnal(entry) && !entry.legendary && !entry.mythical && !entry.provisional && livesIn(entry.id, habitat) && minimumWildLevel(entry) <= highestWildLevel);
      for (let i = 0; i < 2 && visitors.length; i++) {
        const pick = visitors[Math.abs(rx * 73 + rz * 151 + i * 37) % visitors.length];
        if (!pool.some((entry) => entry.id === pick.id)) pool.push(pick);
      }
    }
    // Starter Pokémon stay out of the wild until you've discovered enough towns.
    if (!this.wildStartersUnlocked) {
      let kept = pool.filter((entry) => !isStarterFamily(entry.id));
      // An area made up only of starters borrows its neighbours' Pokémon instead.
      for (let step = 1; !kept.length && step < 12; step++) kept = availableEncounterPool(rx + step, rz - step, habitat, highestWildLevel).filter((entry) => !isStarterFamily(entry.id));
      if (kept.length) { pool.length = 0; pool.push(...kept); }
    }
    const weights = pool.map((entry) => {
      const rarity = rarityOf(entry);
      const favoured = entry.types.some((t) => mood.types.includes(t)) ? mood.boost : 1;
      const dawnRare = mood.rareVisitors && (rarity === 'rare' || rarity === 'very rare') ? 3 : 1;
      const base = RARITY_WEIGHT[rarity] * (favouredBiomes[entry.types[0]]?.includes(biome) ? 1.5 : 0.8) * (regionalIds.has(entry.id) ? 1.5 : 1) * (night && isNocturnal(entry) ? 3 : 1) * favoured * dawnRare;
      return base * (trackingHere && entry.id === tracked ? 8 : 1);
    });
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let roll = Math.random() * total;
    let chosen = pool[pool.length - 1];
    for (let i = 0; i < pool.length; i++) {
      roll -= weights[i];
      if (roll <= 0) { chosen = pool[i]; break; }
    }
    if (trackingHere && this.data.trackedMisses >= 12) chosen = species(tracked!);
    if (trackingHere && chosen.id !== tracked) this.data.trackedMisses++;
    this.startWildBattle(chosen);
    const started = this.battle as Battle | null;
    if (started) started.habitat = habitat;
    return true;
  }

  /** Developer tool: start a battle with a chosen species at a chosen level. */
  devWildBattle(speciesId: number, level: number, shiny = false): void {
    this.startWildBattle(species(speciesId));
    if (this.battle) {
      const wild = makePokemon(speciesId, Math.max(1, Math.min(100, level)), shiny);
      this.battle.wild = wild;
      this.battle.log = `A wild ${monName(wild)} appeared!`;
    }
  }

  /** Is this world's legendary at `key` here right now? (Not caught, and not still away after fleeing.) */
  legendHere(key: string): boolean {
    const state = this.data.legends?.[`${this.data.seed}|${key}`];
    if (state === 'caught') return false;
    return state === undefined || Math.floor((this.data.time ?? 0) / 24) >= state;
  }

  startLegendBattle(speciesId: number, key: string): boolean {
    if (this.battle || !this.data.party.some((mon) => mon.hp > 0)) return false;
    const highest = this.levelBasis;
    const level = Math.min(100, Math.max(35, highest + 8));
    this.startWildBattle(species(speciesId), level);
    const battle = this.battle as Battle | null;
    if (!battle) return false;
    battle.legend = key;
    battle.log = `The legendary ${monName(battle.wild)} appeared!`;
    return true;
  }

  itemFound(key: string): boolean { return (this.data.found ?? []).includes(`${this.data.seed}|${key}`); }

  /** Pick up a hidden item. Returns what you found. */
  pickUp(site: { key: string; kind: string }): string {
    if (this.itemFound(site.key)) return '';
    (this.data.found ??= []).push(`${this.data.seed}|${site.key}`);
    switch (site.kind) {
      case 'poke': this.data.balls += 2; return 'You found 2 Poké Balls!';
      case 'great': this.data.greatBalls += 2; return 'You found 2 Great Balls!';
      case 'ultra': this.data.ultraBalls += 1; return 'You found an Ultra Ball!';
      case 'potion': this.data.potions += 2; return 'You found 2 Potions!';
      case 'berries': this.data.berries = (this.data.berries ?? 0) + 4; return 'You found 4 Berries!';
      case 'stone': this.data.stones += 1; return 'You found an Evolution Item!';
      case 'nugget': this.data.nuggets = (this.data.nuggets ?? 0) + 1; return 'You found a Nugget! A Poké Mart will buy it for ₽5,000.';
      case 'booster': case 'rareheld': {
        const pool: HeldItemId[] = site.kind === 'rareheld' ? ['leftovers', 'focus-sash', 'quick-claw', 'lucky-egg'] : (Object.keys(HELD_ITEMS) as HeldItemId[]).filter((id) => HELD_ITEMS[id].boosts || id === 'oran-berry');
        let h = 0;
        for (const ch of site.key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
        const item = pool[h % pool.length];
        this.addHeld(item);
        return `You found a ${HELD_ITEMS[item].name}! Give it to a Pokémon to hold from the Party screen.`;
      }
      default: this.data.bigNuggets = (this.data.bigNuggets ?? 0) + 1; return 'You found a Big Nugget! A Poké Mart will buy it for ₽20,000.';
    }
  }

  questDone(id: string): boolean { return (this.data.questsDone ?? []).includes(id); }
  activeQuest(id: string): Quest | undefined { return (this.data.quests ?? []).find((q) => q.id === id); }

  acceptQuest(quest: Quest): string {
    const active = this.data.quests ??= [];
    if (this.questDone(quest.id) || active.some((q) => q.id === quest.id)) return 'You\'re already on it.';
    if (active.length >= 3) return 'You can only take on three jobs at once. Finish one first.';
    active.push(quest);
    return quest.kind === 'deliver' ? `You took ${quest.giver.name}'s parcel.` : 'Quest accepted.';
  }

  /** Does the player own a Pokémon of this type (party or storage)? */
  ownsType(type: string): boolean { return [...this.data.party, ...this.data.storage].some((mon) => species(mon.speciesId).types.includes(type)); }

  completeQuest(id: string): string {
    const active = this.data.quests ?? [];
    const quest = active.find((q) => q.id === id);
    if (!quest) return '';
    this.data.quests = active.filter((q) => q !== quest);
    (this.data.questsDone ??= []).push(id);
    this.data.money += quest.reward.money;
    this.data[quest.reward.item] = (this.data[quest.reward.item] ?? 0) + quest.reward.count;
    return `Quest complete! You received ₽${quest.reward.money.toLocaleString()} and ${quest.reward.count} ${({ balls: 'Poké Balls', greatBalls: 'Great Balls', ultraBalls: 'Ultra Balls', potions: 'Potions', berries: 'Berries' })[quest.reward.item]}.`;
  }

  /** Intimidate: a Pokémon entering battle lowers the opponent's Attack. */
  private entered(mon: Pokemon, player: boolean): string {
    if (!this.battle) return '';
    const own = abilityOf(mon);
    const foe = player ? this.battle.wild : this.lead;
    let log = '';
    if (own === 'pressure') log += ` ${monName(mon)} is exerting its Pressure!`;
    if (own === 'intimidate') {
      const theirs = abilityOf(foe);
      if (['inner-focus', 'oblivious', 'own-tempo', 'scrappy'].includes(theirs)) log += ` ${monName(foe)}'s ${abilityName(theirs)} kept it from being intimidated.`;
      else {
        log += ` ${monName(mon)}'s Intimidate: ${this.changeStat(foe, !player, 2, -1, true)}`;
        if (theirs === 'rattled') log += ' ' + this.changeStat(foe, !player, 6, 1, false, ' thanks to Rattled');
      }
    }
    return log;
  }

  /** Give a held item from the bag (any item it was already holding goes back in the bag). */
  giveItem(uid: string, item: HeldItemId | null): string {
    const mon = [...this.data.party, ...this.data.storage].find((entry) => entry.uid === uid);
    if (!mon) return '';
    const bag = this.data.heldItems ??= {};
    if (item && !(bag[item] ?? 0)) return 'You don\'t have that item.';
    if (mon.held) bag[mon.held] = (bag[mon.held] ?? 0) + 1;
    const took = mon.held;
    mon.held = item;
    if (item) bag[item] = (bag[item] ?? 0) - 1;
    return item ? `${monName(mon)} is now holding the ${HELD_ITEMS[item].name}.` : took ? `You took the ${HELD_ITEMS[took].name} from ${monName(mon)}.` : '';
  }

  buyHeld(item: HeldItemId): string {
    const price = HELD_ITEMS[item].price;
    if (this.data.money < price) return `The ${HELD_ITEMS[item].name} costs ₽${price.toLocaleString()}.`;
    this.data.money -= price;
    const bag = this.data.heldItems ??= {};
    bag[item] = (bag[item] ?? 0) + 1;
    return `${HELD_ITEMS[item].name} purchased! Give it to a Pokémon from the Party screen.`;
  }

  addHeld(item: HeldItemId, count = 1): void {
    const bag = this.data.heldItems ??= {};
    bag[item] = (bag[item] ?? 0) + count;
  }

  /** Has this trainer (in this world) already been beaten? */
  beat(key: string): boolean { return (this.data.beaten ?? []).includes(`${this.data.seed}|${key}`); }

  get badgeCount(): number { return this.data.badges?.length ?? 0; }

  startTrainerBattle(spec: TrainerSpec): boolean {
    if (this.battle || !this.data.party.some((mon) => mon.hp > 0)) return false;
    const party = spec.team.map(([id, level]) => makePokemon(id, Math.max(1, Math.min(100, level))));
    // Gym leaders' aces hold a type booster; route trainers sometimes pack an Oran Berry.
    if (spec.kind === 'gym-leader' && spec.badge) party[party.length - 1].held = boosterFor(spec.badge.type);
    else if (spec.prize % 3 === 0) party[0].held = 'oran-berry';
    const first = party[0];
    if (!this.data.seen.includes(first.speciesId)) this.data.seen.push(first.speciesId);
    this.battle = { wild: first, log: `${spec.title} ${spec.name} sent out ${monName(first)}!`, playerStages: {}, wildStages: {}, playerConfusion: 0, wildConfusion: 0, playerSeeded: false, wildSeeded: false, playerProtected: false, wildProtected: false, playerCritBoost: false, wildCritBoost: false, playerAquaRing: false, wildAquaRing: false, playerWish: 0, wildWish: 0, lastPlayerDamage: 0, lastWildDamage: 0, lastPlayerDamageClass: null, lastWildDamageClass: null, trainer: { ...spec, party, index: 0 } };
    this.battle.log += this.entered(this.lead, true) + this.entered(first, false);
    return true;
  }

  private startWildBattle(chosen: Species, fixedLevel?: number): void {
    // Wild Pokémon are 1–3 levels below your strongest Pokémon that can still battle (never below level 2).
    const [lowestWildLevel, highestWildLevel] = wildLevelRange(this.levelBasis);
    const lowest = Math.min(highestWildLevel, Math.max(lowestWildLevel, minimumWildLevel(chosen)));
    const wild = makePokemon(chosen.id, fixedLevel ?? lowest + Math.floor(Math.random() * (highestWildLevel - lowest + 1)), Math.random() < 1 / SHINY_ODDS);
    if (!this.data.seen.includes(chosen.id)) this.data.seen.push(chosen.id);
    if (wild.shiny && !this.data.shinySeen.includes(chosen.id)) this.data.shinySeen.push(chosen.id);
    this.battle = { wild, log: `A wild ${monName(wild)} appeared!`, playerStages: {}, wildStages: {}, playerConfusion: 0, wildConfusion: 0, playerSeeded: false, wildSeeded: false, playerProtected: false, wildProtected: false, playerCritBoost: false, wildCritBoost: false, playerAquaRing: false, wildAquaRing: false, playerWish: 0, wildWish: 0, lastPlayerDamage: 0, lastWildDamage: 0, lastPlayerDamageClass: null, lastWildDamageClass: null };
    this.battle.log += this.entered(this.lead, true) + this.entered(wild, false);
    if (this.data.tracker && this.data.trackedSpeciesId === chosen.id) {
      const previous = this.data.trackedLocationIndex;
      const next = Math.floor(Math.random() * (TRACKER_REGION_OFFSETS.length - 1));
      this.data.trackedLocationIndex = next >= previous ? next + 1 : next;
      this.data.trackedMisses = 0;
      this.battle.log += ' Tracker found a new location.';
    }
  }

  castRod(): 'no-rod' | 'no-bite' | 'encounter' {
    if (!this.data.rod) return 'no-rod';
    if (this.battle || Math.random() >= 0.7) return 'no-bite';
    const chosen = species(FISHING_SPECIES_IDS[Math.floor(Math.random() * FISHING_SPECIES_IDS.length)]);
    this.startWildBattle(chosen);
    return 'encounter';
  }

  /** Reel in a hooked fish: start a battle with a water Pokémon. */
  hookFish(): boolean {
    if (!this.data.rod || this.battle || !this.data.party.length) return false;
    const chosen = species(FISHING_SPECIES_IDS[Math.floor(Math.random() * FISHING_SPECIES_IDS.length)]);
    this.startWildBattle(chosen);
    const hooked = this.battle as Battle | null;
    if (hooked) hooked.habitat = 'water';
    return true;
  }

  attack(moveId: number): string {
    if (!this.battle) return '';
    const attacker = this.lead;
    const defender = this.battle.wild;
    // A charging move strikes this turn whatever you pick; recharging skips the turn.
    const forced = this.battle.playerCharge;
    const chosenMove = forced !== undefined ? move(forced) : this.movesFor(attacker).find((entry) => entry.id === moveId);
    if (!chosenMove) return 'That move is unavailable.';
    if (forced === undefined && !this.battle.playerRecharge && this.ppFor(attacker, chosenMove) <= 0) return `${displayName(chosenMove.name)} has no PP left.`;
    const enemyMove = this.battle.wildCharge !== undefined ? move(this.battle.wildCharge) : this.chooseEnemyMove();
    const claw = (mon: Pokemon) => mon.held === 'quick-claw' && Math.random() < 0.2;
    const playerClaw = claw(attacker), enemyClaw = !playerClaw && claw(defender);
    const enemySpeed = this.battleStat(defender, 5, false), playerSpeed = this.battleStat(attacker, 5, true);
    // Higher priority first, then the faster Pokémon; speed ties are a coin flip.
    const enemyPriority = this.movePriority(defender, enemyMove), playerPriority = this.movePriority(attacker, chosenMove);
    const enemyFirst = enemyPriority > playerPriority || (enemyPriority === playerPriority && (enemyClaw || (!playerClaw && (enemySpeed > playerSpeed || (enemySpeed === playerSpeed && Math.random() < 0.5)))));
    let log = '';
    if (enemyFirst) {
      log = this.enemyTurn(enemyMove);
      if (!this.battle || attacker.hp === 0) { if (this.battle) this.battle.log = log; return log; }
    }
    log += `${log ? ' ' : ''}${this.useMove(attacker, defender, chosenMove, true)}`;
    if (defender.hp === 0 && attacker.hp === 0 && !this.data.party.some((mon) => mon.hp > 0)) { log = this.playerFaint(attacker, log); if (this.battle) this.battle.log = log; return log; }
    if (defender.hp === 0) return this.wildFaint(attacker, defender, log);
    if (attacker.hp === 0) { log = this.playerFaint(attacker, log); if (this.battle) this.battle.log = log; return log; }
    if (!enemyFirst) log += ` ${this.enemyTurn(enemyMove)}`;
    log = this.endTurn(log);
    if (this.battle) this.battle.log = log;
    return log;
  }

  buyBall(kind: BallKind): string {
    const ball = BALLS[kind];
    if (this.data.money < ball.price) return `A ${ball.name} costs ₽${ball.price}.`;
    this.data.money -= ball.price;
    this.data[ball.inventory]++;
    return `${ball.name} purchased!`;
  }

  throwBall(kind: BallKind = 'poke'): string {
    if (!this.battle) return '';
    const ball = BALLS[kind];
    if (this.battle.trainer) return 'You can\'t catch another trainer\'s Pokémon!';
    if (this.data[ball.inventory] <= 0) return `You have no ${ball.name}s.`;
    this.data[ball.inventory]--;
    const wild = this.battle.wild;
    const rate = species(wild.speciesId).captureRate;
    const statusBonus = wild.status === 'sleep' || wild.status === 'freeze' ? 2.5 : wild.status ? 1.5 : 1;
    const chance = Math.min(0.96, Math.max(0.03, ((3 * maxHp(wild) - 2 * wild.hp) * rate) / (3 * maxHp(wild) * 255)) * statusBonus * ball.multiplier);
    if (Math.random() < chance) {
      if (this.data.party.length < 6) this.data.party.push(wild);
      else this.data.storage.push(wild);
      if (!this.data.caught.includes(wild.speciesId)) this.data.caught.push(wild.speciesId);
      if (this.battle.legend) (this.data.legends ??= {})[`${this.data.seed}|${this.battle.legend}`] = 'caught';
      if (wild.shiny && !this.data.shinyCaught.includes(wild.speciesId)) this.data.shinyCaught.push(wild.speciesId);
      if (this.data.trackedSpeciesId === wild.speciesId) {
        this.data.trackedSpeciesId = null;
        this.data.trackedLocationIndex = 0;
        this.data.trackedMisses = 0;
      }
      this.battle = null;
      return `Caught ${monName(wild)}! ${this.data.party.includes(wild) ? 'Added to your party.' : 'Sent to storage.'}`;
    }
    const returned = this.data.ballReturn && Math.random() < BALL_RETURN_ODDS[kind];
    if (returned) this.data[ball.inventory]++;
    const log = this.endTurn(`${monName(wild)} broke free!${returned ? ` Your Ball Return caught the ${ball.name} — it's back in your Bag!` : ''} ${this.enemyTurn()}`);
    if (this.battle) this.battle.log = log;
    return log;
  }

  berryHeal(mon: Pokemon): number { return Math.max(1, Math.ceil(maxHp(mon) * BERRY_HEAL_FRACTION)); }

  /** Eat a berry in battle: restores 10% of the lead's max HP, then the wild Pokémon acts. */
  berry(): string {
    if (!this.battle) return '';
    const lead = this.lead;
    if (!this.data.berries || lead.hp === maxHp(lead)) return 'No berry needed or available.';
    this.data.berries--;
    const healed = Math.min(maxHp(lead) - lead.hp, this.berryHeal(lead));
    lead.hp += healed;
    const log = this.endTurn(`${monName(lead)} ate a berry and recovered ${healed} HP. ${this.enemyTurn()}`);
    if (this.battle) this.battle.log = log;
    return log;
  }

  /** Feed a berry outside battle. Fainted Pokémon need a Centre or a rest instead. */
  feedBerry(uid: string): string {
    const mon = [...this.data.party, ...this.data.storage].find((entry) => entry.uid === uid);
    if (!mon) return 'That Pokémon is not here.';
    if (!this.data.berries) return 'You have no berries.';
    if (mon.hp <= 0) return `${monName(mon)} has fainted — rest at a Centre or an inn.`;
    if (mon.hp >= maxHp(mon)) return `${monName(mon)} is already at full health.`;
    this.data.berries--;
    const healed = Math.min(maxHp(mon) - mon.hp, this.berryHeal(mon));
    mon.hp += healed;
    return `${monName(mon)} ate a berry and recovered ${healed} HP.`;
  }

  /** Pick a bush if it has regrown. Returns berries gained, or 0 if still bare. */
  harvest(key: string, now: number): number {
    this.data.harvested ??= {};
    const last = this.data.harvested[key];
    if (last !== undefined && now - last < BERRY_REGROW_HOURS) return 0;
    const count = 1 + Math.floor(Math.random() * 3);
    this.data.harvested[key] = now;
    this.data.berries = (this.data.berries ?? 0) + count;
    // Forget long-regrown bushes so saves stay small.
    for (const [bush, time] of Object.entries(this.data.harvested)) if (now - time >= BERRY_REGROW_HOURS) delete this.data.harvested[bush];
    return count;
  }

  potion(): string {
    if (!this.battle) return '';
    const lead = this.lead;
    if (!this.data.potions || lead.hp === maxHp(lead)) return 'No potion needed or available.';
    this.data.potions--;
    lead.hp = Math.min(maxHp(lead), lead.hp + 20);
    const log = this.endTurn(`${monName(lead)} recovered HP. ${this.enemyTurn()}`);
    if (this.battle) this.battle.log = log;
    return log;
  }

  run(): string {
    if (!this.battle) return '';
    if (this.battle.trainer) return 'There\'s no running from a trainer battle!';
    this.battle = null;
    return 'Got away safely.';
  }

  switchTo(index: number): string {
    if (!this.battle) return '';
    const mon = this.data.party[index];
    if (!mon || mon.hp <= 0 || mon === this.lead) return 'Choose another healthy Pokémon.';
    const outgoing = this.lead;
    if (outgoing.hp > 0 && abilityOf(outgoing) === 'natural-cure') outgoing.status = null;
    if (outgoing.hp > 0 && abilityOf(outgoing) === 'regenerator') outgoing.hp = Math.min(maxHp(outgoing), outgoing.hp + Math.floor(maxHp(outgoing) / 3));
    [this.data.party[0], this.data.party[index]] = [this.data.party[index], this.data.party[0]];
    this.battle.playerFlashFire = false;
    this.battle.playerCharge = undefined; this.battle.playerRecharge = false; this.battle.playerProtectChain = 0;
    this.battle.playerStages = {};
    this.battle.playerConfusion = 0;
    this.battle.playerSeeded = false;
    this.battle.playerAquaRing = false;
    this.battle.playerCritBoost = false;
    const log = this.endTurn(`Go, ${monName(mon)}!${this.entered(mon, true)} ${this.enemyTurn()}`);
    if (this.battle) this.battle.log = log;
    return log;
  }

  heal(): void { for (const mon of this.data.party) { mon.hp = maxHp(mon); mon.status = null; mon.statusTurns = 0; for (const chosen of availableMoves(mon.speciesId, mon.level)) { mon.pp ??= {}; mon.pp[chosen.id] = chosen.pp; } } }

  buyCampKit(): string {
    if (this.data.campKit) return 'You already own a camping kit.';
    if (this.data.money < CAMP_KIT_PRICE) return `A camping kit costs ₽${CAMP_KIT_PRICE.toLocaleString()}.`;
    this.data.money -= CAMP_KIT_PRICE;
    this.data.campKit = true;
    return 'Camping kit purchased! Use it from your Bag out in the wild to pitch a tent.';
  }

  /** Resting at camp: +1 HP to every conscious, hurt Pokémon. Never revives. Returns how many were helped. */
  campHealTick(): number {
    let helped = 0;
    for (const mon of this.data.party) {
      if (mon.hp <= 0 || mon.hp >= maxHp(mon)) continue;
      mon.hp += 1;
      helped++;
    }
    return helped;
  }

  buyRaft(): string {
    if (this.data.surf) return 'You already own a raft.';
    if (this.data.money < RAFT_PRICE) return `A raft costs ₽${RAFT_PRICE}.`;
    this.data.money -= RAFT_PRICE;
    this.data.surf = true;
    return 'Raft purchased! You can now travel across water.';
  }

  buyRod(): string {
    if (this.data.rod) return 'You already own a fishing rod.';
    if (this.data.money < ROD_PRICE) return `A fishing rod costs ₽${ROD_PRICE}.`;
    this.data.money -= ROD_PRICE;
    this.data.rod = true;
    return 'Fishing rod purchased! Stand beside water and press F or tap Fish.';
  }

  buyBallReturn(): string {
    if (this.data.ballReturn) return 'You already own a Ball Return.';
    if (this.data.money < BALL_RETURN_PRICE) return `A Ball Return costs ₽${BALL_RETURN_PRICE.toLocaleString()}.`;
    this.data.money -= BALL_RETURN_PRICE;
    this.data.ballReturn = true;
    return 'Ball Return purchased! When a Pokémon breaks free, you\'ll sometimes get your ball back (1 in 5 Poké Balls, 1 in 7 Great Balls, 1 in 12 Ultra Balls).';
  }

  buyItemFinder(): string {
    if (this.data.itemFinder) return 'You already own an Itemfinder.';
    if (this.data.money < ITEM_FINDER_PRICE) return `An Itemfinder costs ₽${ITEM_FINDER_PRICE.toLocaleString()}.`;
    this.data.money -= ITEM_FINDER_PRICE;
    this.data.itemFinder = true;
    return 'Itemfinder purchased! Hidden items will now sparkle — look on hilltops and along the roads.';
  }

  buyTracker(): string {
    if (this.data.tracker) return 'You already own a tracker.';
    if (this.data.money < TRACKER_PRICE) return `A tracker costs ₽${TRACKER_PRICE.toLocaleString()}.`;
    this.data.money -= TRACKER_PRICE;
    this.data.tracker = true;
    return 'Tracker purchased! Choose a Pokémon in the Pokédex to track.';
  }

  trackSpecies(id: number): string {
    if (!this.data.tracker) return 'Buy a tracker from a Poké Mart first.';
    if (!Number.isInteger(id) || id < 1 || id > SPECIES.length) return 'Unknown Pokémon.';
    this.data.trackedSpeciesId = this.data.trackedSpeciesId === id ? null : id;
    this.data.trackedLocationIndex = 0;
    this.data.trackedMisses = 0;
    return this.data.trackedSpeciesId ? `Tracking ${displayName(species(id).name)}.` : 'Tracking stopped.';
  }

  evolutionCandidates(mon: Pokemon): Species[] {
    return SPECIES.filter((entry) => entry.evolvesFrom === mon.speciesId);
  }

  evolutionRequirement(mon: Pokemon, target: Species): string {
    const trigger = target.evolution?.trigger;
    if (trigger === 'use-item') return 'Evolution Item';
    if (trigger === 'trade') return 'Link Cable';
    const threshold = target.evolution?.level ?? (species(mon.speciesId).evolvesFrom ? 32 : 20);
    return `Level ${threshold}`;
  }

  evolutionOptions(mon: Pokemon): Species[] {
    return this.evolutionCandidates(mon).filter((target) => {
      const trigger = target.evolution?.trigger;
      if (trigger === 'use-item') return this.data.stones > 0;
      if (trigger === 'trade') return this.data.linkCables > 0;
      return mon.level >= (target.evolution?.level ?? (species(mon.speciesId).evolvesFrom ? 32 : 20));
    });
  }

  evolve(uid: string, targetId: number): string {
    const mon = [...this.data.party, ...this.data.storage].find((entry) => entry.uid === uid);
    if (!mon || !this.evolutionOptions(mon).some((entry) => entry.id === targetId)) return 'This evolution is not available yet.';
    const oldName = monName(mon);
    const oldMax = maxHp(mon);
    const oldHp = mon.hp;
    const trigger = species(targetId).evolution?.trigger;
    if (trigger === 'use-item') this.data.stones--;
    if (trigger === 'trade') this.data.linkCables--;
    this.knownMoves(mon);
    mon.speciesId = targetId;
    mon.hp = oldHp === 0 ? 0 : Math.max(1, Math.round(oldHp / oldMax * maxHp(mon)));
    if (!this.data.caught.includes(targetId)) this.data.caught.push(targetId);
    if (!this.data.seen.includes(targetId)) this.data.seen.push(targetId);
    if (mon.shiny) {
      if (!this.data.shinySeen.includes(targetId)) this.data.shinySeen.push(targetId);
      if (!this.data.shinyCaught.includes(targetId)) this.data.shinyCaught.push(targetId);
    }
    return `${oldName} evolved into ${monName(mon)}!${this.learnNewMoves(mon, mon.level, true)}`;
  }

  locationCoordinates(id: number): { x: number; z: number; habitat: 'Water' | 'Tall grass' } {
    const [rx, rz] = this.trackedRegion(id);
    const water = habitatLabel(id) === 'Water';
    const x = rx * 96 + (water ? 33 : -23);
    const z = rz * 96 + (water ? 13 : -17);
    return { x, z, habitat: water ? 'Water' : 'Tall grass' };
  }

  private trackedRegion(id: number): [number, number] {
    const [rx, rz] = homeRegion(id);
    const [dx, dz] = this.data.tracker && this.data.trackedSpeciesId === id ? TRACKER_REGION_OFFSETS[this.data.trackedLocationIndex] ?? TRACKER_REGION_OFFSETS[0] : TRACKER_REGION_OFFSETS[0];
    return [rx + dx, rz + dz];
  }

  locationHint(id: number): string {
    const { x, z, habitat } = this.locationCoordinates(id);
    return `${habitat} near X ${x}, Z ${z}`;
  }
}

function habitatLabel(id: number): string {
  const entry: Species = species(id);
  return entry.types.includes('water') || entry.types[0] === 'ice' ? 'Water' : 'Tall grass';
}
