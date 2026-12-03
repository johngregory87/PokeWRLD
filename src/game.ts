import { availableMoves, displayName, encounterPool, habitat as speciesHabitat, homeRegion, minimumWildLevel, randomStarter, RARITY_WEIGHT, rarityOf, ROSTER_VERSION, SPECIES, species, STARTER_IDS, type Move, type Species } from './species';
import type { Biome } from './world';

export interface Pokemon {
  uid: string;
  speciesId: number;
  level: number;
  xp: number;
  hp: number;
}

export interface SaveData {
  version: 2;
  rosterVersion: string;
  seed: string;
  x: number;
  z: number;
  money: number;
  balls: number;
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
  trades: string[];
  trackedSpeciesId: number | null;
  trackedMisses: number;
  trackedLocationIndex: number;
}

export interface Battle {
  wild: Pokemon;
  log: string;
  dazedTurns: number;
  guarded: boolean;
}

export const RAFT_PRICE = 1000;
export const ROD_PRICE = 300;
export const TRACKER_PRICE = 750;
export const FISHING_SPECIES_IDS = [129, 60, 118, 72, 194, 270] as const;
const TRACKER_REGION_OFFSETS: ReadonlyArray<readonly [number, number]> = [[0, 0], [2, 0], [0, 2], [-2, 0], [0, -2], [2, 2], [-2, 2], [-2, -2], [2, -2]];

const strong: Record<string, string[]> = {
  normal: [], fire: ['grass', 'ice', 'bug', 'steel'], water: ['fire', 'ground', 'rock'], electric: ['water', 'flying'],
  grass: ['water', 'ground', 'rock'], ice: ['grass', 'ground', 'flying', 'dragon'], fighting: ['normal', 'ice', 'rock', 'dark', 'steel'],
  poison: ['grass', 'fairy'], ground: ['fire', 'electric', 'poison', 'rock', 'steel'], flying: ['grass', 'fighting', 'bug'],
  psychic: ['fighting', 'poison'], bug: ['grass', 'psychic', 'dark'], rock: ['fire', 'ice', 'flying', 'bug'],
  ghost: ['psychic', 'ghost'], dragon: ['dragon'], dark: ['psychic', 'ghost'], steel: ['ice', 'rock', 'fairy'], fairy: ['fighting', 'dragon', 'dark'],
};
const immune: Record<string, string[]> = { normal: ['ghost'], fighting: ['ghost'], poison: ['steel'], ground: ['flying'], electric: ['ground'], psychic: ['dark'], ghost: ['normal'], dragon: ['fairy'] };
const favouredBiomes: Record<string, Biome[]> = {
  normal: ['grassland', 'meadow', 'savanna'], fire: ['desert', 'savanna', 'mountain'], water: ['river', 'coast', 'ocean', 'swamp'], electric: ['grassland', 'mountain'],
  grass: ['forest', 'jungle', 'meadow'], ice: ['tundra', 'mountain'], fighting: ['mountain', 'grassland'], poison: ['swamp', 'jungle'],
  ground: ['desert', 'mountain', 'savanna'], flying: ['coast', 'mountain', 'grassland'], psychic: ['meadow', 'forest'], bug: ['forest', 'jungle', 'swamp'],
  rock: ['mountain', 'desert', 'coast'], ghost: ['swamp', 'forest'], dragon: ['mountain', 'ocean'], dark: ['forest', 'jungle'],
  steel: ['mountain', 'desert'], fairy: ['meadow', 'forest'],
};

export function maxHp(mon: Pokemon): number {
  return Math.floor((2 * species(mon.speciesId).stats[0] * mon.level) / 100) + mon.level + 10;
}

function stat(mon: Pokemon, index: number): number {
  return Math.floor((2 * species(mon.speciesId).stats[index] * mon.level) / 100) + 5;
}

export function makePokemon(speciesId: number, level: number): Pokemon {
  const mon = { uid: crypto.randomUUID(), speciesId, level, xp: level ** 3, hp: 0 };
  mon.hp = maxHp(mon);
  return mon;
}

export function monName(mon: Pokemon): string { return displayName(species(mon.speciesId).name); }

export function xpProgress(mon: Pokemon): { earned: number; needed: number; percent: number } {
  const base = mon.level ** 3;
  const needed = (mon.level + 1) ** 3 - base;
  const earned = Math.max(0, Math.min(needed, mon.xp - base));
  return { earned, needed, percent: earned / needed * 100 };
}

export class Game {
  data: SaveData;
  battle: Battle | null = null;

  constructor(data: SaveData) { this.data = data; }

  static fresh(seed: string, starterId = randomStarter()): Game {
    if (!(STARTER_IDS as readonly number[]).includes(starterId)) throw new Error(`Invalid starter ${starterId}`);
    return new Game({ version: 2, rosterVersion: ROSTER_VERSION, seed, x: 1.5, z: 1.5, money: 500, balls: 8, potions: 3, stones: 0, linkCables: 0, surf: false, rod: false, tracker: false, party: [makePokemon(starterId, 5)], storage: [], seen: [starterId], caught: [starterId], trades: [], trackedSpeciesId: null, trackedMisses: 0, trackedLocationIndex: 0 });
  }

  get lead(): Pokemon { return this.data.party.find((mon) => mon.hp > 0) ?? this.data.party[0]; }
  movesFor(mon: Pokemon): Move[] { return availableMoves(mon.speciesId, mon.level); }

  private attackDamage(attacker: Pokemon, defender: Pokemon, moveType: string, power: number, damageClass: Move['damageClass']): number {
    const defending = species(defender.speciesId).types;
    let multiplier = species(attacker.speciesId).types.includes(moveType) ? 1.5 : 1;
    for (const type of defending) {
      if (immune[moveType]?.includes(type)) multiplier *= 0;
      else if (strong[moveType]?.includes(type)) multiplier *= 2;
      else if (strong[type]?.includes(moveType)) multiplier *= 0.5;
    }
    const attack = stat(attacker, damageClass === 'physical' ? 1 : 3);
    const defense = Math.max(1, stat(defender, damageClass === 'physical' ? 2 : 4));
    return multiplier === 0 ? 0 : Math.max(1, Math.floor((((2 * attacker.level / 5 + 2) * power * attack / defense) / 50 + 2) * multiplier * (0.85 + Math.random() * 0.15)));
  }

  private enemyTurn(): string {
    if (!this.battle) return '';
    if (this.battle.dazedTurns > 0) {
      this.battle.dazedTurns--;
      return `${monName(this.battle.wild)} is dazed and misses a turn.`;
    }
    const defender = this.lead;
    const attacker = this.battle.wild;
    const enemyMoves = this.movesFor(attacker);
    const chosenMove = enemyMoves[Math.floor(Math.random() * enemyMoves.length)];
    if (Math.random() * 100 >= chosenMove.accuracy) return `${monName(attacker)} used ${displayName(chosenMove.name)}, but missed.`;
    const rawDamage = this.attackDamage(attacker, defender, chosenMove.type, Math.min(32, chosenMove.power), chosenMove.damageClass);
    const damage = rawDamage === 0 ? 0 : Math.max(1, Math.floor(rawDamage * (this.battle.guarded ? 0.5 : 1)));
    this.battle.guarded = false;
    defender.hp = Math.max(0, defender.hp - damage);
    if (defender.hp === 0) {
      if (this.data.party.some((mon) => mon.hp > 0)) return `${monName(attacker)} used ${displayName(chosenMove.name)} for ${damage}. ${monName(defender)} fainted! ${monName(this.lead)} stepped in.`;
      this.data.x = 1.5;
      this.data.z = 1.5;
      this.heal();
      this.battle = null;
      return `Your party fainted. You recovered at Firstfield.`;
    }
    return `${monName(attacker)} used ${displayName(chosenMove.name)} for ${damage}.`;
  }

  beginEncounter(rx: number, rz: number, habitat: 'grass' | 'water', biome: Biome = 'grassland'): boolean {
    if (this.battle) return false;
    const highestLevel = Math.max(...this.data.party.map((mon) => mon.level));
    const highestWildLevel = highestLevel + 2;
    const regionalPool = encounterPool(rx, rz, habitat);
    let pool = regionalPool.filter((entry) => minimumWildLevel(entry) <= highestWildLevel);
    if (!pool.length) {
      // Some regional groups contain only evolutions. Keep the habitat active
      // with an unevolved relative until those species can appear naturally.
      const roots = regionalPool.map((entry) => {
        let root = entry;
        while (root.evolvesFrom) root = species(root.evolvesFrom);
        return root;
      });
      pool = [...new Map(roots.filter((entry) => speciesHabitat(entry.id) === habitat).map((entry) => [entry.id, entry])).values()];
      if (!pool.length) pool = [species(habitat === 'water' ? 7 : 10)];
    }
    const tracked = this.data.tracker ? this.data.trackedSpeciesId : null;
    const trackedHome = tracked ? this.trackedRegion(tracked) : null;
    const trackingHere = tracked !== null && trackedHome?.[0] === rx && trackedHome?.[1] === rz && speciesHabitat(tracked) === habitat && minimumWildLevel(species(tracked)) <= highestWildLevel;
    if (trackingHere && !pool.some((entry) => entry.id === tracked)) pool.push(species(tracked));
    const weights = pool.map((entry) => {
      const base = RARITY_WEIGHT[rarityOf(entry)] * (favouredBiomes[entry.types[0]]?.includes(biome) ? 1.5 : 0.8);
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
    return true;
  }

  private startWildBattle(chosen: Species): void {
    const highestLevel = Math.max(...this.data.party.map((mon) => mon.level));
    const lowestWildLevel = Math.max(1, highestLevel - 2, minimumWildLevel(chosen));
    const highestWildLevel = highestLevel + 2;
    const wild = makePokemon(chosen.id, lowestWildLevel + Math.floor(Math.random() * (highestWildLevel - lowestWildLevel + 1)));
    if (!this.data.seen.includes(chosen.id)) this.data.seen.push(chosen.id);
    this.battle = { wild, log: `A wild ${monName(wild)} appeared!`, dazedTurns: 0, guarded: false };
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

  attack(moveId: number): string {
    if (!this.battle) return '';
    const attacker = this.lead;
    const defender = this.battle.wild;
    const chosenMove = this.movesFor(attacker).find((entry) => entry.id === moveId);
    if (!chosenMove) return 'That move is unavailable.';
    if (Math.random() * 100 >= chosenMove.accuracy) {
      const log = `${monName(attacker)} used ${displayName(chosenMove.name)}, but missed. ${this.enemyTurn()}`;
      if (this.battle) this.battle.log = log;
      return log;
    }
    const damage = this.attackDamage(attacker, defender, chosenMove.type, chosenMove.power, chosenMove.damageClass);
    defender.hp = Math.max(0, defender.hp - damage);
    let log = `${monName(attacker)} used ${displayName(chosenMove.name)} for ${damage} damage.`;
    if (defender.hp === 0) {
      const xpGain = defender.level * 12;
      const moneyGain = 30 + defender.level * 5;
      attacker.xp += xpGain;
      this.data.money += moneyGain;
      const oldLevel = attacker.level;
      while (attacker.xp >= (attacker.level + 1) ** 3) attacker.level++;
      if (attacker.level > oldLevel) attacker.hp += maxHp(attacker) - (Math.floor((2 * species(attacker.speciesId).stats[0] * oldLevel) / 100) + oldLevel + 10);
      this.battle = null;
      const readyToEvolve = attacker.level > oldLevel && this.evolutionOptions(attacker).some((entry) => entry.evolution?.trigger !== 'use-item' && entry.evolution?.trigger !== 'trade');
      return `${log} Wild ${monName(defender)} fainted. Gained ${xpGain} XP and ₽${moneyGain}${attacker.level > oldLevel ? `, and reached level ${attacker.level}` : ''}${readyToEvolve ? '. Ready to evolve in Party' : ''}.`;
    }
    log += ` ${this.enemyTurn()}`;
    if (this.battle) this.battle.log = log;
    return log;
  }

  throwBall(): string {
    if (!this.battle) return '';
    if (this.data.balls <= 0) return 'You have no Poké Balls.';
    this.data.balls--;
    const wild = this.battle.wild;
    const rate = species(wild.speciesId).captureRate;
    const chance = Math.min(0.96, Math.max(0.03, ((3 * maxHp(wild) - 2 * wild.hp) * rate) / (3 * maxHp(wild) * 255)) * (this.battle.dazedTurns > 0 ? 1.4 : 1));
    if (Math.random() < chance) {
      if (this.data.party.length < 6) this.data.party.push(wild);
      else this.data.storage.push(wild);
      if (!this.data.caught.includes(wild.speciesId)) this.data.caught.push(wild.speciesId);
      if (this.data.trackedSpeciesId === wild.speciesId) {
        this.data.trackedSpeciesId = null;
        this.data.trackedLocationIndex = 0;
        this.data.trackedMisses = 0;
      }
      this.battle = null;
      return `Caught ${monName(wild)}! ${this.data.party.includes(wild) ? 'Added to your party.' : 'Sent to storage.'}`;
    }
    const log = `${monName(wild)} broke free! ${this.enemyTurn()}`;
    if (this.battle) this.battle.log = log;
    return log;
  }

  potion(): string {
    if (!this.battle) return '';
    const lead = this.lead;
    if (!this.data.potions || lead.hp === maxHp(lead)) return 'No potion needed or available.';
    this.data.potions--;
    lead.hp = Math.min(maxHp(lead), lead.hp + 20);
    const log = `${monName(lead)} recovered HP. ${this.enemyTurn()}`;
    if (this.battle) this.battle.log = log;
    return log;
  }

  guard(): string {
    if (!this.battle) return '';
    this.battle.guarded = true;
    const log = `${monName(this.lead)} braced for the next hit. ${this.enemyTurn()}`;
    if (this.battle) this.battle.log = log;
    return log;
  }

  daze(): string {
    if (!this.battle) return '';
    const success = Math.random() < 0.65;
    if (success) this.battle.dazedTurns = 2;
    const log = `${monName(this.lead)} used Daze. ${success ? this.enemyTurn() : `It failed. ${this.enemyTurn()}`}`;
    if (this.battle) this.battle.log = log;
    return log;
  }

  run(): string {
    if (!this.battle) return '';
    if (Math.random() < 0.9) { this.battle = null; return 'Got away safely.'; }
    const log = `Could not escape. ${this.enemyTurn()}`;
    if (this.battle) this.battle.log = log;
    return log;
  }

  switchTo(index: number): string {
    if (!this.battle) return '';
    const mon = this.data.party[index];
    if (!mon || mon.hp <= 0 || mon === this.lead) return 'Choose another healthy Pokémon.';
    [this.data.party[0], this.data.party[index]] = [this.data.party[index], this.data.party[0]];
    const log = `Go, ${monName(mon)}! ${this.enemyTurn()}`;
    if (this.battle) this.battle.log = log;
    return log;
  }

  heal(): void { for (const mon of this.data.party) mon.hp = maxHp(mon); }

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

  buyTracker(): string {
    if (this.data.tracker) return 'You already own a tracker.';
    if (this.data.money < TRACKER_PRICE) return `A tracker costs ₽${TRACKER_PRICE}.`;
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
    mon.speciesId = targetId;
    mon.hp = oldHp === 0 ? 0 : Math.max(1, Math.round(oldHp / oldMax * maxHp(mon)));
    if (!this.data.caught.includes(targetId)) this.data.caught.push(targetId);
    if (!this.data.seen.includes(targetId)) this.data.seen.push(targetId);
    return `${oldName} evolved into ${monName(mon)}!`;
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
