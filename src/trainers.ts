/**
 * Trainers: gym leaders and their gym trainers (one gym per city), and the
 * trainers you meet out on the routes. Node-safe and deterministic per world.
 */
import { RELEASED_SPECIES, minimumWildLevel, type Species } from './species';

export interface TrainerSpec {
  /** Unique per world: beaten trainers are remembered by this. */
  key: string;
  name: string;
  title: string;
  /** Character outfit index for the 3D model. */
  outfit: number;
  team: Array<[speciesId: number, level: number]>;
  prize: number;
  kind: 'gym-trainer' | 'gym-leader' | 'route';
  badge?: Badge;
  intro: string;
  defeat: string;
}

export interface Badge { id: string; name: string; type: string; colour: string; city: string }

export interface Gym {
  key: string;
  city: string;
  type: string;
  badge: Badge;
  leader: string;
  colour: string;
}

/** Gym themes: badge name and colour per type. */
export const GYM_TYPES: Record<string, { badge: string; colour: string; motto: string }> = {
  normal: { badge: 'Hearth', colour: '#b8b08a', motto: 'Strength in simplicity.' },
  fire: { badge: 'Ember', colour: '#ee7a3a', motto: 'Feel the heat!' },
  water: { badge: 'Tide', colour: '#4a8fe0', motto: 'Go with the flow — if you can.' },
  grass: { badge: 'Bloom', colour: '#5cb85a', motto: 'Patience grows the strongest roots.' },
  electric: { badge: 'Volt', colour: '#f2c933', motto: 'Shockingly fast!' },
  ice: { badge: 'Glacier', colour: '#7fd0e0', motto: 'Keep your cool.' },
  fighting: { badge: 'Knuckle', colour: '#c8503c', motto: 'Train hard, fight fair.' },
  poison: { badge: 'Venom', colour: '#a45cc4', motto: 'A little goes a long way.' },
  ground: { badge: 'Quake', colour: '#d6a858', motto: 'Stand your ground.' },
  flying: { badge: 'Gale', colour: '#8fa8f0', motto: 'Rise above it all.' },
  psychic: { badge: 'Mind', colour: '#f05a8c', motto: 'I saw you coming.' },
  bug: { badge: 'Hive', colour: '#a8b82a', motto: 'Small, but never weak.' },
  rock: { badge: 'Boulder', colour: '#b8a052', motto: 'Rock-solid resolve.' },
  ghost: { badge: 'Shade', colour: '#6c5aa8', motto: 'Boo.' },
  dragon: { badge: 'Wyrm', colour: '#6f4ae8', motto: 'Only the bold tame dragons.' },
  dark: { badge: 'Dusk', colour: '#5a4a42', motto: 'Fight in the shadows.' },
  steel: { badge: 'Iron', colour: '#a8a8c0', motto: 'Unbending, unbreaking.' },
  fairy: { badge: 'Charm', colour: '#ee98c8', motto: 'Cute and dangerous.' },
};
const TYPE_ORDER = Object.keys(GYM_TYPES);

const FIRST = ['Ada', 'Bram', 'Cora', 'Dex', 'Elsa', 'Finn', 'Gwen', 'Hugo', 'Isla', 'Jasper', 'Kit', 'Lena', 'Milo', 'Nora', 'Otto', 'Pia', 'Quinn', 'Rosa', 'Sol', 'Tess', 'Ugo', 'Vera', 'Wren', 'Xan', 'Yara', 'Zed', 'Ines', 'Rory', 'Maeve', 'Theo'];
const ROUTE_TITLES = ['Youngster', 'Lass', 'Hiker', 'Camper', 'Picnicker', 'Bug Catcher', 'Fisher', 'Ace Trainer', 'Birdkeeper', 'Swimmer', 'Rancher', 'Backpacker'];

function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) { h ^= value.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** Small seeded random generator. */
function rng(seed: string): () => number {
  let s = hashString(seed) || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1_000_000) / 1_000_000; };
}

const byType = new Map<string, Species[]>();
function speciesOfType(type: string): Species[] {
  let list = byType.get(type);
  if (!list) {
    list = RELEASED_SPECIES.filter((s) => s.types.includes(type) && !s.legendary && !s.mythical && !s.provisional);
    byType.set(type, list);
  }
  return list;
}

/** A believable Pokémon of `type` (or any type) at `level`: fully evolved forms only once they'd have evolved. */
function pickSpecies(random: () => number, level: number, type: string | null, avoid: Set<number>): number {
  const pool = (type ? speciesOfType(type) : RELEASED_SPECIES.filter((s) => !s.legendary && !s.mythical && !s.provisional))
    .filter((s) => minimumWildLevel(s) <= level && !avoid.has(s.id));
  // Prefer the most evolved stage a trainer could have at this level.
  const evolved = pool.filter((s) => !pool.some((other) => other.evolvesFrom === s.id && minimumWildLevel(other) <= level));
  const list = evolved.length ? evolved : pool.length ? pool : RELEASED_SPECIES.filter((s) => !s.legendary && !s.mythical && !s.provisional && minimumWildLevel(s) <= level);
  const chosen = list[Math.floor(random() * list.length)];
  avoid.add(chosen.id);
  return chosen.id;
}

export function gymFor(seed: string, city: { x: number; z: number; name: string }): Gym {
  const random = rng(`${seed}:gym:${city.x},${city.z}`);
  const type = TYPE_ORDER[Math.floor(random() * TYPE_ORDER.length)];
  const theme = GYM_TYPES[type];
  const leader = FIRST[Math.floor(random() * FIRST.length)];
  const key = `gym:${city.x},${city.z}`;
  return { key, city: city.name, type, leader, colour: theme.colour, badge: { id: key, name: `${theme.badge} Badge`, type, colour: theme.colour, city: city.name } };
}

/**
 * Trainers follow the same levels as wild Pokémon: within two levels either side of your strongest Pokémon
 * (never below 2), and only species that could be met at that level.
 */
export function trainerLevel(random: () => number, partyLevel: number, min = -2, max = 2): number {
  return Math.max(2, Math.min(100, partyLevel + min + Math.floor(random() * (max - min + 1))));
}

export function gymTrainers(seed: string, gym: Gym, badges: number, partyLevel: number): TrainerSpec[] {
  const random = rng(`${seed}:${gym.key}:team`);
  const theme = GYM_TYPES[gym.type];
  const trainers: TrainerSpec[] = [];
  for (let i = 0; i < 2; i++) {
    const avoid = new Set<number>();
    const team: TrainerSpec['team'] = [];
    for (let k = 0; k < 2 + (badges >= 4 ? 1 : 0); k++) { const level = trainerLevel(random, partyLevel, -2, 0); team.push([pickSpecies(random, level, gym.type, avoid), level]); }
    const level = Math.max(...team.map((t) => t[1]));
    const name = FIRST[Math.floor(random() * FIRST.length)];
    trainers.push({
      key: `${gym.key}:trainer:${i}`, name, title: 'Gym Trainer', outfit: 2 + i * 3, team, prize: 40 * level, kind: 'gym-trainer',
      intro: i === 0 ? `Think you can take on ${gym.leader}? Get past me first!` : `${gym.leader} trained me personally. ${theme.motto}`,
      defeat: i === 0 ? 'Not bad… The leader is waiting at the back.' : 'Alright, you\'ve earned your shot.',
    });
  }
  const avoid = new Set<number>();
  const count = Math.min(6, 3 + Math.floor(badges / 3));
  const team: TrainerSpec['team'] = [];
  // The leader's team sits at the top of the wild range; their ace is the strongest.
  for (let k = 0; k < count; k++) { const level = k === count - 1 ? Math.max(2, Math.min(100, partyLevel + 2)) : trainerLevel(random, partyLevel, 0, 1); team.push([pickSpecies(random, level, gym.type, avoid), level]); }
  trainers.push({
    key: `${gym.key}:leader`, name: gym.leader, title: 'Gym Leader', outfit: 8, team, prize: 100 * Math.max(...team.map((t) => t[1])), kind: 'gym-leader', badge: gym.badge,
    intro: `I'm ${gym.leader}, leader of the ${gym.city} Gym. ${theme.motto} Show me what you've got!`,
    defeat: `You've beaten me fair and square. The ${gym.badge.name} is yours!`,
  });
  return trainers;
}

/** A route trainer standing at a spot in the wild. */
export function routeTrainer(seed: string, x: number, z: number, partyLevel: number, biomeType: string | null): TrainerSpec {
  const random = rng(`${seed}:route:${x},${z}`);
  const title = ROUTE_TITLES[Math.floor(random() * ROUTE_TITLES.length)];
  const name = FIRST[Math.floor(random() * FIRST.length)];
  const avoid = new Set<number>();
  const team: TrainerSpec['team'] = [];
  const count = 1 + Math.floor(random() * (partyLevel > 25 ? 3 : 2));
  for (let k = 0; k < count; k++) { const level = trainerLevel(random, partyLevel); team.push([pickSpecies(random, level, random() < 0.6 ? biomeType : null, avoid), level]); }
  const level = Math.max(...team.map((t) => t[1]));
  const lines = [
    ['You want to battle? You\'re on!', 'Aww, I lost…'],
    ['You look strong. Let\'s see!', 'You really are strong!'],
    ['I\'ve been training out here all week!', 'Back to training, I guess.'],
    ['Nobody passes without a battle!', 'Fine, fine, you can pass.'],
    ['Perfect weather for a battle!', 'That was a good one.'],
  ][Math.floor(random() * 5)];
  return { key: `route:${x},${z}`, name, title, outfit: [1, 2, 3, 4, 5, 6, 2, 3][Math.floor(random() * 8)], team, prize: 25 * level * count, kind: 'route', intro: lines[0], defeat: lines[1] };
}

/** Route trainers look around: their base facing, swinging left and right every few seconds. */
export function trainerFacing(site: { x: number; facing: number }, seconds: number): number {
  const phase = Math.floor(seconds / 3.5 + (site.x % 7));
  return site.facing + [0, 0.9, 0, -0.9][((phase % 4) + 4) % 4];
}

/** A Pokémon type that suits a biome, for route trainers' teams. */
export const BIOME_TYPE: Record<string, string> = {
  grassland: 'normal', meadow: 'fairy', forest: 'bug', jungle: 'grass', mountain: 'rock', desert: 'ground',
  swamp: 'poison', tundra: 'ice', savanna: 'ground', river: 'water', coast: 'water', ocean: 'water',
};
