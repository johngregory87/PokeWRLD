/**
 * Abilities and held items. Every Pokémon has one of its species' real abilities (two regular ones and a rarer
 * hidden one, from PokeAPI). The battle engine implements the ones in ACTIVE_ABILITIES; the rest are shown with
 * their in-game description but have no effect here (most depend on weather, double battles or items we don't have).
 * Node-safe.
 */
import abilityData from './data/abilities.json';
import { species } from './species';

export type AbilityId = string;

export const ABILITIES: Record<string, { name: string; text: string }> = abilityData;

/** Abilities the battle engine knows how to use. */
export const ACTIVE_ABILITIES = new Set<string>([
  // Power and damage
  'blaze', 'torrent', 'overgrow', 'swarm', 'guts', 'adaptability', 'huge-power', 'pure-power', 'hustle', 'technician', 'iron-fist', 'reckless',
  'strong-jaw', 'mega-launcher', 'tough-claws', 'sheer-force', 'sharpness', 'steelworker', 'water-bubble', 'transistor', 'dragons-maw', 'rocky-payload',
  'aerilate', 'pixilate', 'refrigerate', 'galvanize', 'normalize', 'sniper', 'tinted-lens', 'scrappy', 'unaware', 'flash-fire',
  // Defence
  'thick-fat', 'solid-rock', 'filter', 'prism-armor', 'multiscale', 'shadow-shield', 'heatproof', 'dry-skin', 'fluffy', 'ice-scales', 'fur-coat',
  'marvel-scale', 'purifying-salt', 'sturdy', 'battle-armor', 'shell-armor', 'wonder-guard', 'magic-guard', 'rock-head',
  // Immunities and absorbing
  'levitate', 'volt-absorb', 'water-absorb', 'lightning-rod', 'storm-drain', 'motor-drive', 'sap-sipper', 'earth-eater', 'well-baked-body', 'soundproof', 'bulletproof',
  // Status
  'insomnia', 'vital-spirit', 'sweet-veil', 'limber', 'immunity', 'pastel-veil', 'water-veil', 'thermal-exchange', 'magma-armor', 'own-tempo', 'oblivious',
  'inner-focus', 'shield-dust', 'early-bird', 'synchronize', 'corrosion', 'shed-skin', 'poison-heal', 'natural-cure', 'regenerator', 'comatose',
  // Contact
  'static', 'poison-point', 'flame-body', 'effect-spore', 'rough-skin', 'iron-barbs', 'cute-charm', 'gooey', 'tangling-hair', 'poison-touch',
  // Stats
  'intimidate', 'clear-body', 'white-smoke', 'full-metal-body', 'hyper-cutter', 'big-pecks', 'keen-eye', 'simple', 'contrary', 'defiant', 'competitive',
  'speed-boost', 'moxie', 'chilling-neigh', 'grim-neigh', 'justified', 'rattled', 'weak-armor', 'stamina', 'water-compaction', 'steam-engine', 'anger-point', 'steadfast', 'quick-feet',
  // Moves and turns
  'compound-eyes', 'no-guard', 'skill-link', 'serene-grace', 'stench', 'prankster', 'gale-wings', 'triage', 'pressure', 'pickup', 'super-luck', 'merciless',
]);

/** Stand-in for species without ability data (provisional ones): a classic ability for one of its types. */
const BY_TYPE: Record<string, string> = {
  fire: 'blaze', water: 'torrent', grass: 'overgrow', bug: 'swarm', electric: 'static', poison: 'poison-point', rock: 'sturdy',
  ground: 'solid-rock', steel: 'clear-body', ice: 'thick-fat', psychic: 'magic-guard', ghost: 'levitate', dragon: 'rough-skin',
  dark: 'intimidate', fairy: 'cute-charm', fighting: 'guts', flying: 'keen-eye', normal: 'adaptability',
};

/** A species' abilities: [first, second (or null), hidden (or null)]. */
export function speciesAbilities(speciesId: number): Array<string | null> {
  const entry = species(speciesId);
  if (entry.abilities?.[0] && !entry.provisional) return entry.abilities;
  return [BY_TYPE[entry.types[(speciesId * 7) % entry.types.length]] ?? 'adaptability', null, null];
}

/** A Pokémon's ability: its species' ability in the slot it was born with (kept through evolution). */
export function abilityOf(mon: { speciesId: number; abilitySlot?: number }): AbilityId {
  const list = speciesAbilities(mon.speciesId);
  return list[mon.abilitySlot ?? 0] ?? list[0]!;
}

/** Pick an ability slot for a new Pokémon: either regular ability, and the hidden one 1 time in 20. */
export function rollAbilitySlot(speciesId: number, random = Math.random): number {
  const list = speciesAbilities(speciesId);
  if (list[2] && random() < 1 / 20) return 2;
  return list[1] && random() < 0.5 ? 1 : 0;
}

export function abilityName(id: AbilityId): string { return ABILITIES[id]?.name ?? id.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' '); }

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
