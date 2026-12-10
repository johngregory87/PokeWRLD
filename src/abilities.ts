/**
 * Abilities and held items. Each Pokémon gets a classic ability that suits one
 * of its types (picked by species, so every Clefairy has the same one).
 * Node-safe.
 */
import { species } from './species';

export type AbilityId =
  | 'blaze' | 'torrent' | 'overgrow' | 'swarm' | 'static' | 'poison-point' | 'sturdy' | 'solid-rock' | 'clear-body'
  | 'thick-fat' | 'magic-guard' | 'levitate' | 'rough-skin' | 'intimidate' | 'cute-charm' | 'guts' | 'keen-eye' | 'adaptability';

export const ABILITIES: Record<AbilityId, { name: string; text: string }> = {
  blaze: { name: 'Blaze', text: 'Fire moves are 1.5× stronger when its HP is low.' },
  torrent: { name: 'Torrent', text: 'Water moves are 1.5× stronger when its HP is low.' },
  overgrow: { name: 'Overgrow', text: 'Grass moves are 1.5× stronger when its HP is low.' },
  swarm: { name: 'Swarm', text: 'Bug moves are 1.5× stronger when its HP is low.' },
  static: { name: 'Static', text: 'Physical attackers may be paralysed.' },
  'poison-point': { name: 'Poison Point', text: 'Physical attackers may be poisoned.' },
  sturdy: { name: 'Sturdy', text: 'Survives a knockout blow from full HP with 1 HP.' },
  'solid-rock': { name: 'Solid Rock', text: 'Takes less damage from super-effective moves.' },
  'clear-body': { name: 'Clear Body', text: 'Opponents can\'t lower its stats.' },
  'thick-fat': { name: 'Thick Fat', text: 'Takes half damage from Fire and Ice moves.' },
  'magic-guard': { name: 'Magic Guard', text: 'Only hurt by direct attacks — no burn, poison, seeding or recoil damage.' },
  levitate: { name: 'Levitate', text: 'Floats, so Ground moves miss it.' },
  'rough-skin': { name: 'Rough Skin', text: 'Physical attackers take damage too.' },
  intimidate: { name: 'Intimidate', text: 'Lowers the opponent\'s Attack when it enters battle.' },
  'cute-charm': { name: 'Cute Charm', text: 'Physical attackers may become confused.' },
  guts: { name: 'Guts', text: 'Attack is 1.5× when it has a status problem (and burns don\'t weaken it).' },
  'keen-eye': { name: 'Keen Eye', text: 'Its accuracy can\'t be lowered.' },
  adaptability: { name: 'Adaptability', text: 'Moves of its own type are 2× instead of 1.5×.' },
};

const BY_TYPE: Record<string, AbilityId> = {
  fire: 'blaze', water: 'torrent', grass: 'overgrow', bug: 'swarm', electric: 'static', poison: 'poison-point', rock: 'sturdy',
  ground: 'solid-rock', steel: 'clear-body', ice: 'thick-fat', psychic: 'magic-guard', ghost: 'levitate', dragon: 'rough-skin',
  dark: 'intimidate', fairy: 'cute-charm', fighting: 'guts', flying: 'keen-eye', normal: 'adaptability',
};

export function abilityOf(speciesId: number): AbilityId {
  const types = species(speciesId).types;
  return BY_TYPE[types[(speciesId * 7) % types.length]] ?? 'adaptability';
}

export const PINCH_TYPE: Partial<Record<AbilityId, string>> = { blaze: 'fire', torrent: 'water', overgrow: 'grass', swarm: 'bug' };

export type HeldItemId =
  | 'oran-berry' | 'leftovers' | 'quick-claw' | 'focus-sash' | 'lucky-egg'
  | 'charcoal' | 'mystic-water' | 'miracle-seed' | 'magnet' | 'never-melt-ice' | 'black-belt' | 'poison-barb' | 'soft-sand'
  | 'sharp-beak' | 'twisted-spoon' | 'silver-powder' | 'hard-stone' | 'spell-tag' | 'dragon-fang' | 'black-glasses' | 'metal-coat'
  | 'silk-scarf' | 'fairy-feather';

export interface HeldItem { name: string; text: string; price: number; boosts?: string }

const booster = (name: string, type: string): HeldItem => ({ name, text: `${type[0].toUpperCase()}${type.slice(1)} moves are 1.2× stronger.`, price: 1000, boosts: type });

export const HELD_ITEMS: Record<HeldItemId, HeldItem> = {
  'oran-berry': { name: 'Oran Berry', text: 'Restores a quarter of its HP once it drops to half. Used up.', price: 300 },
  leftovers: { name: 'Leftovers', text: 'Restores a little HP at the end of every turn.', price: 2500 },
  'quick-claw': { name: 'Quick Claw', text: 'Sometimes lets it move first.', price: 1500 },
  'focus-sash': { name: 'Focus Sash', text: 'Survives a knockout blow from full HP with 1 HP. Used up.', price: 2000 },
  'lucky-egg': { name: 'Lucky Egg', text: 'Earns 1.5× XP.', price: 3000 },
  charcoal: booster('Charcoal', 'fire'), 'mystic-water': booster('Mystic Water', 'water'), 'miracle-seed': booster('Miracle Seed', 'grass'),
  magnet: booster('Magnet', 'electric'), 'never-melt-ice': booster('Never-Melt Ice', 'ice'), 'black-belt': booster('Black Belt', 'fighting'),
  'poison-barb': booster('Poison Barb', 'poison'), 'soft-sand': booster('Soft Sand', 'ground'), 'sharp-beak': booster('Sharp Beak', 'flying'),
  'twisted-spoon': booster('Twisted Spoon', 'psychic'), 'silver-powder': booster('Silver Powder', 'bug'), 'hard-stone': booster('Hard Stone', 'rock'),
  'spell-tag': booster('Spell Tag', 'ghost'), 'dragon-fang': booster('Dragon Fang', 'dragon'), 'black-glasses': booster('Black Glasses', 'dark'),
  'metal-coat': booster('Metal Coat', 'steel'), 'silk-scarf': booster('Silk Scarf', 'normal'), 'fairy-feather': booster('Fairy Feather', 'fairy'),
};

/** The type-boosting item for a type. */
export function boosterFor(type: string): HeldItemId {
  return (Object.keys(HELD_ITEMS) as HeldItemId[]).find((id) => HELD_ITEMS[id].boosts === type) ?? 'silk-scarf';
}
