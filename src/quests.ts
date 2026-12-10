/**
 * Townsfolk quests: house residents ask you to show them a Pokémon, deliver a
 * parcel to someone in another town, or find a Pokémon that ran off.
 * Deterministic per world and house; Node-safe.
 */
import { RELEASED_SPECIES, type Species } from './species';
import type { Building, World } from './world';

export type QuestKind = 'show' | 'deliver' | 'lost';

export interface Quest {
  /** "seed|x,z" of the giver's house. */
  id: string;
  kind: QuestKind;
  giver: { x: number; z: number; town: string; name: string };
  /** Show: a Pokémon of this type. */
  type?: string;
  /** Deliver: the house to take the parcel to. */
  target?: { x: number; z: number; town: string; name: string };
  /** Lost: where the Pokémon is hiding, and which one. */
  spot?: { x: number; z: number };
  speciesId?: number;
  /** Lost: found it and it's following you home. */
  found?: boolean;
  reward: { money: number; item: 'balls' | 'greatBalls' | 'ultraBalls' | 'potions' | 'berries'; count: number };
}

const NAMES = ['Mrs Hartley', 'Old Tom', 'Granny Pip', 'Mr Okafor', 'Little Ivy', 'Aunt Rosa', 'Farmer Giles', 'Mrs Chen', 'Uncle Bo', 'Miss Penny', 'Grandpa Joe', 'Mrs Patel', 'Young Leo', 'Mr Fitz', 'Nana Lu'];
const SHOW_TYPES = ['fire', 'water', 'grass', 'electric', 'bug', 'flying', 'rock', 'ground', 'poison', 'psychic', 'fighting', 'ice', 'ghost', 'fairy', 'normal', 'dark', 'steel', 'dragon'];

function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) { h ^= value.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed: string): () => number {
  let s = hashString(seed) || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1_000_000) / 1_000_000; };
}

export const residentName = (seed: string, house: { x: number; z: number }) => NAMES[hashString(`${seed}:resident:${house.x},${house.z}`) % NAMES.length];

const COMMON: Species[] = RELEASED_SPECIES.filter((s) => !s.evolvesFrom && !s.legendary && !s.mythical && !s.provisional && s.captureRate >= 120);

/** The quest this house's resident has, if any (about three in five houses). */
export function questFor(seed: string, world: World, house: Building): Quest | null {
  if (house.kind !== 'house') return null;
  const random = rng(`${seed}:quest:${house.x},${house.z}`);
  if (random() > 0.6) return null;
  const town = world.settlementNear(house.x, house.z);
  if (!town) return null;
  const giver = { x: house.x, z: house.z, town: town.name, name: residentName(seed, house) };
  const id = `${seed}|${house.x},${house.z}`;
  const roll = random();
  if (roll < 0.35) {
    // Deliver a parcel to a house in a nearby settlement.
    const gx = Math.round(town.x / 96), gz = Math.round(town.z / 96);
    const options: Building[] = [];
    for (let r = 1; r <= 3 && options.length === 0; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const other = world.settlementAtGrid(gx + dx, gz + dz);
      if (other) options.push(...world.buildings(other).filter((b) => b.kind === 'house'));
    }
    if (options.length) {
      const to = options[Math.floor(random() * options.length)];
      const toTown = world.settlementNear(to.x, to.z)!;
      return { id, kind: 'deliver', giver, target: { x: to.x, z: to.z, town: toTown.name, name: residentName(seed, to) }, reward: { money: 400 + Math.round(Math.hypot(to.x - house.x, to.z - house.z)) * 3, item: 'potions', count: 2 } };
    }
  }
  if (roll < 0.65) {
    // A Pokémon ran off into the countryside near town.
    for (let i = 0; i < 30; i++) {
      const angle = random() * Math.PI * 2, distance = town.radius + 10 + random() * 22;
      const x = Math.floor(town.x + Math.cos(angle) * distance), z = Math.floor(town.z + Math.sin(angle) * distance);
      const tile = world.tile(x, z);
      if ((tile.kind === 'ground' || tile.kind === 'grass') && !tile.tree && !tile.feature && !tile.building && !tile.settlement && !world.trainerAt(x, z)) {
        const pet = COMMON[Math.floor(random() * COMMON.length)];
        return { id, kind: 'lost', giver, spot: { x, z }, speciesId: pet.id, reward: { money: 600, item: 'greatBalls', count: 3 } };
      }
    }
  }
  const type = SHOW_TYPES[Math.floor(random() * SHOW_TYPES.length)];
  return { id, kind: 'show', giver, type, reward: { money: 350, item: random() < 0.5 ? 'balls' : 'berries', count: 5 } };
}

export const REWARD_NAMES: Record<Quest['reward']['item'], string> = { balls: 'Poké Balls', greatBalls: 'Great Balls', ultraBalls: 'Ultra Balls', potions: 'Potions', berries: 'Berries' };

/** One line describing what's left to do. */
export function questSummary(quest: Quest, displayName: (n: string) => string, speciesName: (id: number) => string): string {
  if (quest.kind === 'show') return `Show ${quest.giver.name} in ${quest.giver.town} a ${displayName(quest.type!)}-type Pokémon.`;
  if (quest.kind === 'deliver') return `Deliver ${quest.giver.name}'s parcel to ${quest.target!.name} in ${quest.target!.town}.`;
  return quest.found
    ? `Take ${speciesName(quest.speciesId!)} home to ${quest.giver.name} in ${quest.giver.town}.`
    : `Find ${quest.giver.name}'s ${speciesName(quest.speciesId!)} — last seen in the countryside near ${quest.giver.town} (marked on your map).`;
}
