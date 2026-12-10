/**
 * Legendary Pokémon: each lives at one special spot in the world and appears
 * only under the right conditions. Deterministic per world; Node-safe.
 */
import { RELEASED_SPECIES } from './species';

export type ShrineKind = 'ruins' | 'cave' | 'storm' | 'churchyard' | 'summit' | 'ocean';

const POOLS: Record<ShrineKind, string[]> = {
  ruins: ['psychic', 'ghost'],
  cave: ['rock', 'steel', 'ice', 'ground'],
  storm: ['electric'],
  churchyard: ['ghost', 'dark'],
  summit: ['ice', 'flying', 'dragon'],
  ocean: ['water'],
};

/** How many of each kind of site hold a legendary. */
const ODDS: Record<ShrineKind, number> = { ruins: 0.35, cave: 0.35, storm: 1, churchyard: 0.4, summit: 1, ocean: 1 };

function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) { h ^= value.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

const pools = new Map<ShrineKind, number[]>();
function poolFor(kind: ShrineKind): number[] {
  let list = pools.get(kind);
  if (!list) {
    list = RELEASED_SPECIES.filter((s) => (s.legendary || s.mythical) && !s.provisional && s.types.some((t) => POOLS[kind].includes(t))).map((s) => s.id);
    pools.set(kind, list);
  }
  return list;
}

/** The legendary living at this shrine (or null if this one is empty). */
export function legendFor(seed: string, kind: ShrineKind, key: string): number | null {
  const h = hashString(`${seed}:legend:${key}`);
  if ((h % 1000) / 1000 >= ODDS[kind]) return null;
  const pool = poolFor(kind);
  return pool.length ? pool[Math.floor(h / 1000) % pool.length] : null;
}

export const SHRINE_HINTS: Record<ShrineKind, string> = {
  ruins: 'The statue\'s eyes begin to glow…',
  cave: 'The great crystal hums and cracks with light…',
  storm: 'Lightning strikes the lamp — something huge is circling the lighthouse!',
  churchyard: 'The air turns ice-cold. Something rises from between the graves…',
  summit: 'The wind howls across the summit — a great shape descends from the clouds!',
  ocean: 'The sea churns. Something enormous has taken the bait!',
};
