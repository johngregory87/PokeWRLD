import manifest from './data/species.json';
import extraSpriteIds from './data/sprite-extra-ids.json';

export interface Species {
  id: number;
  name: string;
  types: string[];
  stats: number[];
  weight: number;
  captureRate: number;
  /** Real abilities: [first, second or null, hidden or null] (PokeAPI identifiers). */
  abilities?: Array<string | null>;
  /** Lives only in water (fish, shellfish, jellyfish, whales…). Other Water types also come onto land. */
  aquatic?: boolean;
  /** Experience group: 1 slow, 2 medium, 3 fast, 4 medium-slow, 5 erratic, 6 fluctuating. */
  growthRate: number;
  /** Base experience yield (used in the XP formula). */
  baseExp: number;
  /** Effort values given when defeated: HP, Atk, Def, SpA, SpD, Spe. */
  evYield: number[];
  evolvesFrom: number | null;
  legendary: boolean;
  mythical: boolean;
  learnset: Array<[number, number]>;
  evolution: EvolutionRule | null;
  provisional?: boolean;
}

export interface EvolutionRule {
  trigger: string;
  level: number | null;
  item: string | null;
  heldItem: string | null;
  timeOfDay: string | null;
}

export interface Move {
  id: number;
  name: string;
  type: string;
  power: number;
  pp: number;
  accuracy: number | null;
  priority: number;
  target: number;
  effectId: number;
  effectChance: number;
  damageClass: 'physical' | 'special' | 'status';
  category: string;
  ailment: string;
  ailmentChance: number;
  flinchChance: number;
  statChance: number;
  minHits: number;
  maxHits: number;
  drain: number;
  healing: number;
  critRate: number;
  statChanges: Array<[number, number]>;
  /** In-game description (PokeAPI). */
  text?: string;
}

export const ROSTER_VERSION = manifest.version;
export const SPECIES = manifest.species as Species[];
export const SPECIES_COUNT = SPECIES.length;
export const NUMBERED_SPECIES_COUNT = SPECIES.filter((entry) => !entry.provisional).length;
/** Species past #1025 only join the game once a sprite for them has been imported (see scripts/import-new-sprites.mjs). */
const SPRITED_NEWER = new Set<number>(extraSpriteIds as number[]);
export function isReleased(id: number): boolean { return id <= 1025 || SPRITED_NEWER.has(id); }
export const RELEASED_SPECIES = SPECIES.filter((entry) => isReleased(entry.id));
export const RELEASED_COUNT = RELEASED_SPECIES.length;
/** Map any id onto a playable species, leaving playable ones unchanged. */
export function releasedId(id: number): number { return isReleased(id) ? id : ((id - 1) % 1025) + 1; }
const ALL_STARTER_IDS = [
  1, 4, 7, 152, 155, 158, 252, 255, 258, 387, 390, 393, 495, 498, 501,
  650, 653, 656, 722, 725, 728, 810, 813, 816, 906, 909, 912, 1026, 1027, 1028,
];
// Generations are offered three at a time, so a generation appears only when all three starters are playable.
/** Whether a species is one of the starters or evolves from one (Bulbasaur, Ivysaur, Venusaur…). */
export function isStarterFamily(id: number): boolean {
  let entry: Species | undefined = species(id);
  for (let i = 0; entry && i < 4; i++) {
    if (ALL_STARTER_IDS.includes(entry.id)) return true;
    entry = entry.evolvesFrom ? species(entry.evolvesFrom) : undefined;
  }
  return false;
}

export const STARTER_IDS: readonly number[] = ALL_STARTER_IDS.filter((_, index, list) => list.slice(index - (index % 3), index - (index % 3) + 3).every(isReleased));
export type Rarity = 'common' | 'uncommon' | 'rare' | 'very rare' | 'legendary' | 'mythical';
export const RARITY_WEIGHT: Record<Rarity, number> = {
  common: 48, uncommon: 20, rare: 7, 'very rare': 2, legendary: 0.35, mythical: 0.15,
};

export function rarityOf(entry: Species): Rarity {
  if (entry.mythical) return 'mythical';
  if (entry.legendary) return 'legendary';
  if (entry.captureRate <= 30) return 'very rare';
  if (entry.captureRate <= 75) return 'rare';
  if (entry.captureRate <= 150) return 'uncommon';
  return 'common';
}

export function randomStarter(excludeId?: number): number {
  const choices = STARTER_IDS.filter((id) => id !== excludeId);
  return choices[Math.floor(Math.random() * choices.length)];
}
const MOVES = manifest.moves as unknown as Record<string, Move>;
export const TYPE_CHART = manifest.typeChart as Record<string, number>;
const FALLBACK_MOVE: Move = { id: 0, name: 'struggle', type: 'normal', power: 50, pp: 1, accuracy: null, priority: 0, target: 10, effectId: 0, effectChance: 0, damageClass: 'physical', category: 'damage', ailment: 'none', ailmentChance: 0, flinchChance: 0, statChance: 0, minHits: 1, maxHits: 1, drain: -25, healing: 0, critRate: 0, statChanges: [] };

export function move(id: number): Move {
  return MOVES[id] ?? FALLBACK_MOVE;
}

export function typeEffectiveness(attackType: string, defenseTypes: string[]): number {
  return defenseTypes.reduce((factor, type) => factor * (TYPE_CHART[`${attackType}:${type}`] ?? 1), 1);
}

export function availableMoves(speciesId: number, level: number): Move[] {
  const seen = new Set<number>();
  const chosen: Move[] = [];
  for (const [atLevel, moveId] of [...species(speciesId).learnset].reverse()) {
    if (atLevel > level || seen.has(moveId)) continue;
    seen.add(moveId);
    chosen.push(move(moveId));
    if (chosen.length >= 4) break;
  }
  return chosen.length ? chosen.reverse() : [FALLBACK_MOVE];
}

export function species(id: number): Species {
  const entry = SPECIES[id - 1];
  if (!entry || entry.id !== id) throw new Error(`Unknown species ${id}`);
  return entry;
}

// A wild evolution must have reached its own evolution level and any earlier
// level-gated stage. Item and trade evolutions inherit their parent's minimum.
// On top of that, powerful Pokémon (by base stat total) only turn up once you're
// strong enough — like the games, where you don't meet Aerodactyl or Honchkrow on Route 1.
const minimumWildLevels = new Map<number, number>();
export function minimumWildLevel(entry: Species): number {
  const cached = minimumWildLevels.get(entry.id);
  if (cached !== undefined) return cached;
  const strength = Math.max(1, Math.floor((entry.stats.reduce((sum, value) => sum + value, 0) - 330) / 6));
  if (!entry.evolvesFrom) { minimumWildLevels.set(entry.id, strength); return strength; }
  const parent = species(entry.evolvesFrom);
  const parentMinimum = minimumWildLevel(parent);
  const trigger = entry.evolution?.trigger;
  const level = trigger === 'use-item' || trigger === 'trade'
    ? parentMinimum
    : entry.evolution?.level ?? (parent.evolvesFrom ? 32 : 20);
  const minimum = Math.max(parentMinimum, level, strength);
  minimumWildLevels.set(entry.id, minimum);
  return minimum;
}

export function displayName(name: string): string {
  return name.split('-').map((part) => part[0]?.toUpperCase() + part.slice(1)).join(' ');
}

export function dexNumber(entry: Species): string {
  return entry.provisional ? `P${entry.id - NUMBERED_SPECIES_COUNT}` : `#${String(entry.id).padStart(4, '0')}`;
}

/** Where a species mainly lives (for hints): only true water-dwellers count as water. */
export function habitat(id: number): 'water' | 'grass' {
  return species(id).aquatic ? 'water' : 'grass';
}

/**
 * Whether a species can turn up on this kind of tile. Fish and other water-only Pokémon never leave the water;
 * Water types that also live on land (Squirtle, Psyduck, Golduck…) can be met in both.
 */
export function livesIn(id: number, tile: 'water' | 'grass'): boolean {
  const entry = species(id);
  return tile === 'water' ? !!entry.aquatic || entry.types.includes('water') : !entry.aquatic;
}

// Ten species share each nearby region. The list is finite, while the world continues forever.
const homeRegions: Array<[number, number]> = [];
let x = 0;
let z = 0;
let dx = 1;
let dz = 0;
let legLength = 1;
let legProgress = 0;
let turns = 0;
while (homeRegions.length < Math.ceil(SPECIES_COUNT / 10)) {
  homeRegions.push([x, z]);
  x += dx;
  z += dz;
  legProgress++;
  if (legProgress === legLength) {
    [dx, dz] = [-dz, dx];
    legProgress = 0;
    turns++;
    if (turns % 2 === 0) legLength++;
  }
}
const regionIndices = new Map(homeRegions.map(([rx, rz], index) => [`${rx},${rz}`, index]));

export function homeRegion(id: number): [number, number] {
  return homeRegions[Math.floor((id - 1) / 10)];
}

export function encounterPool(rx: number, rz: number, tile: 'water' | 'grass'): Species[] {
  const index = regionIndices.get(`${rx},${rz}`);
  if (index === undefined) {
    const offset = Math.abs((rx * 499 + rz * 991) % SPECIES_COUNT);
    const randomPool = Array.from({ length: 10 }, (_, i) => species((offset + i * 31) % SPECIES_COUNT + 1)).filter((entry) => livesIn(entry.id, tile) && isReleased(entry.id));
    return randomPool.length ? randomPool : [species(tile === 'water' ? 7 : 10)];
  }
  const localPool = SPECIES.slice(index * 10, index * 10 + 10).filter((entry) => livesIn(entry.id, tile) && isReleased(entry.id));
  return localPool.length ? localPool : [species(tile === 'water' ? 7 : 10)];
}

// Fill sparse low-level routes with unevolved relatives, then nearby routes.
// The original region remains the core of the pool as the party levels up.
export function availableEncounterPool(rx: number, rz: number, tile: 'water' | 'grass', highestWildLevel: number): Species[] {
  const available = new Map<number, Species>();
  const addRegion = (regionX: number, regionZ: number): void => {
    for (const entry of encounterPool(regionX, regionZ, tile)) {
      let candidate = entry;
      while (minimumWildLevel(candidate) > highestWildLevel && candidate.evolvesFrom) candidate = species(candidate.evolvesFrom);
      if (livesIn(candidate.id, tile) && minimumWildLevel(candidate) <= highestWildLevel) available.set(candidate.id, candidate);
    }
  };
  addRegion(rx, rz);
  for (let radius = 1; radius <= 2 && available.size < 4; radius++) {
    for (let dz = -radius; dz <= radius && available.size < 4; dz++) {
      for (let dx = -radius; dx <= radius && available.size < 4; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) === radius) addRegion(rx + dx, rz + dz);
      }
    }
  }
  return [...available.values()];
}
