export const CHUNK_SIZE = 24;
const REGION_SIZE = 96;
const BIOME_SIZE = 480;

export type TileKind = 'water' | 'grass' | 'ground' | 'road' | 'bridge' | 'plaza';
export type Biome = 'grassland' | 'meadow' | 'forest' | 'jungle' | 'mountain' | 'desert' | 'swamp' | 'tundra' | 'savanna' | 'river' | 'coast' | 'ocean';
export type BuildingKind = 'centre' | 'shop' | 'house' | 'inn' | 'casino' | 'travel' | 'trade';
/** Scenery placed by the world generator. Obstacles block walking; the rest are decoration. */
export type Feature = 'boulder' | 'log' | 'stump' | 'berry' | 'haybale' | 'menhir' | 'bench' | 'well' | 'signpost' | 'falls';
const OBSTACLES: ReadonlySet<Feature> = new Set(['boulder', 'log', 'haybale', 'menhir', 'bench', 'well']);
const FEATURE_TABLE: Partial<Record<Biome, Array<[Feature, number]>>> = {
  grassland: [['boulder', 0.006], ['log', 0.004], ['stump', 0.006], ['berry', 0.004], ['menhir', 0.0015]],
  meadow: [['berry', 0.005], ['haybale', 0.008], ['stump', 0.004], ['menhir', 0.002]],
  forest: [['log', 0.02], ['stump', 0.025], ['boulder', 0.006], ['berry', 0.003]],
  jungle: [['log', 0.025], ['boulder', 0.008], ['stump', 0.01]],
  mountain: [['boulder', 0.05], ['menhir', 0.004]],
  desert: [['boulder', 0.02]],
  swamp: [['log', 0.03], ['stump', 0.02]],
  tundra: [['boulder', 0.025]],
  savanna: [['boulder', 0.012], ['haybale', 0.006], ['stump', 0.005]],
  coast: [['boulder', 0.008], ['log', 0.006]],
};

export interface Settlement {
  x: number;
  z: number;
  kind: 'town' | 'city';
  name: string;
  radius: number;
}

export interface Building {
  x: number;
  z: number;
  kind: BuildingKind;
  width: number;
  depth: number;
  /** Built in a city (hotel, towers) rather than a town (B&B, cottages). */
  city?: boolean;
}

export interface TraderSite { x: number; z: number; index: number; extent: number; key: string }
export interface TraderPosition { x: number; z: number; heading: number; walking: boolean }

// Traders follow the clear streets through a settlement and pause at each stop.
export function traderPosition(site: TraderSite, time: number): TraderPosition {
  const walkSeconds = 4.2;
  const stopSeconds = 2.8;
  const legSeconds = walkSeconds + stopSeconds;
  const phase = (time + site.index * legSeconds * 1.5) / legSeconds;
  const leg = Math.floor(phase) % 4;
  const progress = Math.min(1, (phase - Math.floor(phase)) * legSeconds / walkSeconds);
  const stops = [-site.extent, 0, site.extent, 0, -site.extent];
  const along = stops[leg] + (stops[leg + 1] - stops[leg]) * progress;
  const direction = Math.sign(stops[leg + 1] - stops[leg]);
  const walking = progress < 1;
  return site.index % 2 === 0
    ? { x: site.x + along, z: site.z + (site.index === 2 ? 0.7 : -0.7), heading: direction > 0 ? Math.PI / 2 : -Math.PI / 2, walking }
    : { x: site.x + 0.7, z: site.z + along, heading: direction > 0 ? 0 : Math.PI, walking };
}

export interface Tile {
  kind: TileKind;
  biome: Biome;
  island: boolean;
  shade: number;
  tree: boolean;
  building: Building | null;
  settlement: Settlement | null;
  feature: Feature | null;
  /** True when a feature blocks walking. */
  obstacle: boolean;
  /** Text for signposts (the settlement they point to). */
  label: string | null;
  /** Facing for oriented features, in radians. */
  facing: number;
}

export interface PondSite { x: number; z: number; radius: number; falls: boolean }

export interface BoatSite { x: number; z: number; variant: number; heading: number }

function stringSeed(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

interface BiomeSite { x: number; z: number; biome: Biome }
const landBiomes: Biome[] = ['grassland', 'meadow', 'forest', 'jungle', 'mountain', 'desert', 'swamp', 'tundra', 'savanna'];

export class World {
  readonly seed: string;
  private readonly seedNumber: number;
  private readonly settlementCache = new Map<string, Settlement | null>();
  private readonly buildingCache = new Map<string, Building[]>();
  private readonly biomeCache = new Map<string, BiomeSite>();

  constructor(seed: string) {
    this.seed = seed;
    this.seedNumber = stringSeed(seed);
  }

  private hash(x: number, z: number, salt = 0): number {
    let h = this.seedNumber ^ Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(salt, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  private noise(x: number, z: number, salt: number): number {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const sx = fx * fx * (3 - 2 * fx);
    const sz = fz * fz * (3 - 2 * fz);
    const a = this.hash(ix, iz, salt);
    const b = this.hash(ix + 1, iz, salt);
    const c = this.hash(ix, iz + 1, salt);
    const d = this.hash(ix + 1, iz + 1, salt);
    return (a + (b - a) * sx) * (1 - sz) + (c + (d - c) * sx) * sz;
  }

  private fractal(x: number, z: number, salt: number): number {
    return this.noise(x, z, salt) * 0.55 + this.noise(x * 2, z * 2, salt + 1) * 0.3 + this.noise(x * 4, z * 4, salt + 2) * 0.15;
  }

  private biomeSite(gx: number, gz: number): BiomeSite {
    const key = `${gx},${gz}`;
    const cached = this.biomeCache.get(key);
    if (cached) return cached;
    const result = {
      x: gx * BIOME_SIZE + (gx === 0 && gz === 0 ? 0 : (this.hash(gx, gz, 201) - 0.5) * 150),
      z: gz * BIOME_SIZE + (gx === 0 && gz === 0 ? 0 : (this.hash(gx, gz, 202) - 0.5) * 150),
      biome: gx === 0 && gz === 0 ? 'grassland' as Biome : landBiomes[Math.floor(this.hash(gx, gz, 203) * landBiomes.length)],
    };
    this.biomeCache.set(key, result);
    if (this.biomeCache.size > 256) this.biomeCache.delete(this.biomeCache.keys().next().value!);
    return result;
  }

  // Each site owns several 96-unit settlement cells. A noisy 72-unit border
  // mixes neighbouring zone types without a straight biome seam.
  landBiome(x: number, z: number): Biome {
    const gx = Math.round(x / BIOME_SIZE), gz = Math.round(z / BIOME_SIZE);
    let nearest: BiomeSite | null = null, second: BiomeSite | null = null;
    let firstDistance = Infinity, secondDistance = Infinity;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const site = this.biomeSite(gx + dx, gz + dz);
      const distance = (x - site.x) ** 2 + (z - site.z) ** 2;
      if (distance < firstDistance) { second = nearest; secondDistance = firstDistance; nearest = site; firstDistance = distance; }
      else if (distance < secondDistance) { second = site; secondDistance = distance; }
    }
    const difference = Math.sqrt(secondDistance) - Math.sqrt(firstDistance);
    if (second && difference < 72) {
      const secondaryChance = (72 - difference) / 144;
      if (this.noise(x * 0.13, z * 0.13, 204) < secondaryChance) return second.biome;
    }
    return nearest!.biome;
  }

  settlementAtGrid(gx: number, gz: number): Settlement | null {
    const key = `${gx},${gz}`;
    if (this.settlementCache.has(key)) return this.settlementCache.get(key)!;
    const roll = this.hash(gx, gz, 81);
    let result: Settlement | null = null;
    const centerX = gx * REGION_SIZE, centerZ = gz * REGION_SIZE;
    const openSea = Math.hypot(centerX, centerZ) > 55 && this.fractal(centerX * 0.003, centerZ * 0.003, 11) < 0.42;
    if ((gx === 0 && gz === 0) || (roll < 0.37 && !openSea)) {
      const kind = gx === 0 && gz === 0 ? 'town' : this.hash(gx, gz, 82) < 0.12 ? 'city' : 'town';
      const syllables = ['Ash', 'Brook', 'Cedar', 'Dawn', 'Elm', 'Fern', 'Gold', 'Harbor', 'Ivy', 'Juniper', 'Moss', 'Oak', 'Pine', 'River', 'Stone', 'Willow'];
      const a = syllables[Math.floor(this.hash(gx, gz, 83) * syllables.length)];
      const b = ['ford', 'vale', 'haven', 'wick', 'mere', 'field'][Math.floor(this.hash(gx, gz, 84) * 6)];
      result = { x: gx === 0 ? 0 : gx * REGION_SIZE, z: gz === 0 ? 0 : gz * REGION_SIZE, kind, name: gx === 0 && gz === 0 ? 'Firstfield' : a + b, radius: kind === 'city' ? 25 : 16 };
    }
    this.settlementCache.set(key, result);
    if (this.settlementCache.size > 512) this.settlementCache.delete(this.settlementCache.keys().next().value!);
    return result;
  }

  settlementNear(x: number, z: number): Settlement | null {
    const gx = Math.round(x / REGION_SIZE);
    const gz = Math.round(z / REGION_SIZE);
    const settlement = this.settlementAtGrid(gx, gz);
    if (!settlement) return null;
    return Math.hypot(x - settlement.x, z - settlement.z) <= settlement.radius + 2 ? settlement : null;
  }

  traders(settlement: Settlement): TraderSite[] {
    return Array.from({ length: settlement.kind === 'city' ? 3 : 2 }, (_, index) => ({
      x: settlement.x, z: settlement.z, index,
      extent: settlement.kind === 'city' ? 10 : 7,
      key: `${settlement.x},${settlement.z}:trader:${index}`,
    }));
  }

  buildings(settlement: Settlement): Building[] {
    const key = `${settlement.x},${settlement.z}`;
    const cached = this.buildingCache.get(key);
    if (cached) return cached;
    const coordinates = settlement.kind === 'city' ? [-20, -12, -4, 4, 12, 20] : [-13, -5, 5, 13];
    const serviceOffset = settlement.kind === 'city' ? 4 : 5;
    const buildings: Building[] = [];
    for (const dx of coordinates) {
      for (const dz of coordinates) {
        if (Math.hypot(dx, dz) > settlement.radius - 1) continue;
        if (Math.abs(dx) < 4 || Math.abs(dz) < 4) continue;
        const kind: BuildingKind = dz === -serviceOffset && dx === -serviceOffset ? 'centre'
          : dz === -serviceOffset && dx === serviceOffset ? 'shop'
          : dz === serviceOffset && dx === -serviceOffset ? 'inn'
          : settlement.kind === 'city' && dz === serviceOffset && dx === serviceOffset ? 'casino'
          : settlement.kind === 'city' && dz === -serviceOffset && dx === -12 ? 'travel'
          : settlement.kind === 'city' && dz === -serviceOffset && dx === 12 ? 'trade' : 'house';
        const roll = this.hash(settlement.x + dx, settlement.z + dz, 91);
        if (kind === 'house' && roll < (settlement.kind === 'city' ? 0.12 : 0.32)) continue;
        buildings.push({ x: settlement.x + dx, z: settlement.z + dz, kind, width: 3, depth: 3, city: settlement.kind === 'city' });
      }
    }
    this.buildingCache.set(key, buildings);
    if (this.buildingCache.size > 128) this.buildingCache.delete(this.buildingCache.keys().next().value!);
    return buildings;
  }

  buildingAt(x: number, z: number): Building | null {
    const settlement = this.settlementNear(x, z);
    if (!settlement) return null;
    return this.buildings(settlement).find((b) => Math.abs(x - b.x) < b.width / 2 && Math.abs(z - b.z) < b.depth / 2) ?? null;
  }

  serviceDoorAt(x: number, z: number, nextZ: number): Building | null {
    const building = this.buildingDoorAt(x, z, nextZ);
    return building?.kind === 'house' ? null : building;
  }

  buildingDoorAt(x: number, z: number, nextZ: number): Building | null {
    if (nextZ >= z) return null;
    const settlement = this.settlementAtGrid(Math.round(x / REGION_SIZE), Math.round(z / REGION_SIZE));
    if (!settlement) return null;
    return this.buildings(settlement).find((building) =>
      Math.abs(x - (building.x + 0.5)) <= 0.7 &&
      z >= building.z + 2.25 && z <= building.z + 3.1 &&
      nextZ <= building.z + 2.25
    ) ?? null;
  }

  isWaterEdge(x: number, z: number): boolean {
    const tx = Math.floor(x), tz = Math.floor(z);
    if (this.tile(tx, tz).kind === 'water') return false;
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => this.tile(tx + dx, tz + dz).kind === 'water');
  }

  private oceanIslandAt(x: number, z: number): boolean {
    const grid = 32;
    const gx = Math.floor(x / grid), gz = Math.floor(z / grid);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const ix = gx + dx, iz = gz + dz;
      if (this.hash(ix, iz, 301) >= 0.28) continue;
      const cx = ix * grid + 6 + Math.floor(this.hash(ix, iz, 302) * 20);
      const cz = iz * grid + 6 + Math.floor(this.hash(ix, iz, 303) * 20);
      if (Math.hypot(cx, cz) < 70 || this.fractal(cx * 0.003, cz * 0.003, 11) >= 0.39) continue;
      const radius = 1.4 + this.hash(ix, iz, 304) * 1.9;
      const roughness = (this.noise(x * 0.55, z * 0.55, 305) - 0.5) * 0.55;
      if (Math.hypot(x + 0.5 - cx, z + 0.5 - cz) < radius + roughness) return true;
    }
    return false;
  }

  /** Small ponds scattered across the countryside, kept clear of towns and the start. */
  private pondSite(ix: number, iz: number): PondSite | null {
    const grid = 40;
    if (this.hash(ix, iz, 401) >= 0.42) return null;
    const x = ix * grid + 8 + this.hash(ix, iz, 402) * 24;
    const z = iz * grid + 8 + this.hash(ix, iz, 403) * 24;
    if (Math.hypot(x, z) < 34) return null;
    const settlement = this.settlementAtGrid(Math.round(x / REGION_SIZE), Math.round(z / REGION_SIZE));
    if (settlement && Math.hypot(x - settlement.x, z - settlement.z) < settlement.radius + 9) return null;
    const regionX = Math.round(x / REGION_SIZE) * REGION_SIZE, regionZ = Math.round(z / REGION_SIZE) * REGION_SIZE;
    if (Math.hypot(x - (regionX - 23), z - (regionZ - 17)) < 12) return null;
    const radius = 2.2 + this.hash(ix, iz, 404) * 2.8;
    const biome = this.landBiome(x, z);
    const falls = radius > 3 && ['mountain', 'forest', 'jungle', 'tundra', 'grassland'].includes(biome) && this.hash(ix, iz, 406) < 0.6;
    return { x, z, radius, falls };
  }

  private pondAt(x: number, z: number): PondSite | null {
    const grid = 40;
    const gx = Math.floor(x / grid), gz = Math.floor(z / grid);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const site = this.pondSite(gx + dx, gz + dz);
      if (!site) continue;
      const rough = (this.noise(x * 0.4, z * 0.4, 405) - 0.5) * 1.4;
      if (Math.hypot(x + 0.5 - site.x, z + 0.5 - site.z) < site.radius + rough) return site;
    }
    return null;
  }

  boatInChunk(cx: number, cz: number): BoatSite | null {
    if (this.hash(cx, cz, 311) >= 0.46) return null;
    const x = cx * CHUNK_SIZE + 4 + Math.floor(this.hash(cx, cz, 312) * (CHUNK_SIZE - 8));
    const z = cz * CHUNK_SIZE + 4 + Math.floor(this.hash(cx, cz, 313) * (CHUNK_SIZE - 8));
    for (const [dx, dz] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
      const tile = this.tile(x + dx, z + dz);
      if (tile.kind !== 'water' || tile.biome !== 'ocean') return null;
    }
    return { x: x + 0.5, z: z + 0.5, variant: Math.floor(this.hash(cx, cz, 314) * 3), heading: this.hash(cx, cz, 315) * Math.PI * 2 };
  }

  tile(x: number, z: number): Tile {
    const settlement = this.settlementNear(x, z);
    const building = settlement ? this.buildingAt(x, z) : null;
    const shore = this.fractal(x * 0.003, z * 0.003, 11);
    const land = this.landBiome(x, z);
    const distFromSpawn = Math.hypot(x, z);
    const regionX = Math.round(x / REGION_SIZE) * REGION_SIZE;
    const regionZ = Math.round(z / REGION_SIZE) * REGION_SIZE;
    const meadow = Math.hypot(x - (regionX - 23), z - (regionZ - 17)) < 6;
    const lakeX = Math.round(x / REGION_SIZE) * REGION_SIZE + 33;
    const lakeZ = Math.round(z / REGION_SIZE) * REGION_SIZE + 13;
    const lake = Math.hypot(x - lakeX, z - lakeZ) < 7 + this.noise(x * 0.15, z * 0.15, 19) * 3;
    const riverBand = Math.round((x - 58) / BIOME_SIZE);
    const riverX = riverBand * BIOME_SIZE + 58 + Math.sin(z * 0.012 + riverBand * 1.7) * 18 + (this.noise(z * 0.015, riverBand * 0.7, 25) - 0.5) * 12;
    const riverNS = (riverBand === 0 || this.hash(riverBand, 0, 205) < 0.57) && Math.abs(x - riverX) < 2.5;
    const riverBandZ = Math.round((z - 236) / BIOME_SIZE);
    const riverZ = riverBandZ * BIOME_SIZE + 236 + Math.sin(x * 0.011 + riverBandZ * 2.3) * 22 + (this.noise(x * 0.015, riverBandZ * 0.9, 26) - 0.5) * 12;
    const riverEW = this.hash(0, riverBandZ, 206) < 0.5 && Math.abs(z - riverZ) < 2.2;
    const river = riverNS || riverEW;
    const pond = !settlement && distFromSpawn > 25 ? this.pondAt(x, z) : null;
    const ocean = shore < 0.42 && distFromSpawn > 55;
    const island = ocean && !settlement && this.oceanIslandAt(x, z);
    const water = !settlement && !meadow && !island && (lake || river || ocean || pond !== null) && distFromSpawn > 13;
    const roadX = Math.abs(x - Math.round(x / REGION_SIZE) * REGION_SIZE - Math.sin(z * 0.025) * 2) < 1.15;
    const roadZ = Math.abs(z - Math.round(z / REGION_SIZE) * REGION_SIZE - Math.sin(x * 0.025) * 2) < 1.15;
    const road = !ocean && (roadX || roadZ);
    let biome: Biome = island ? 'coast' : water ? ocean ? 'ocean' : river ? 'river' : land === 'swamp' ? 'swamp' : 'river' : ocean || (shore < 0.47 && distFromSpawn > 55) ? 'coast' : land;
    if (settlement) biome = land;
    let kind: TileKind = water ? 'water' : 'ground';
    if (road) kind = water ? 'bridge' : 'road';
    if (settlement) kind = Math.abs(x - settlement.x) < 2 || Math.abs(z - settlement.z) < 2 ? 'plaza' : 'ground';
    const grassDensity: Record<Biome, number> = {
      grassland: 0.48, meadow: 0.38, forest: 0.52, jungle: 0.54, mountain: 0.7, desert: 0.78,
      swamp: 0.49, tundra: 0.69, savanna: 0.61, river: 0.49, coast: 0.62, ocean: 1,
    };
    if (!water && !settlement && !road && this.fractal(x * 0.09, z * 0.09, 53) > grassDensity[biome] && this.hash(x, z, 54) > 0.16) kind = 'grass';
    if (meadow && !settlement) kind = 'grass';
    const treeDensity: Record<Biome, number> = {
      grassland: 0.035, meadow: 0.018, forest: 0.17, jungle: 0.27, mountain: 0.03, desert: 0.002,
      swamp: 0.11, tundra: 0.015, savanna: 0.06, river: 0.04, coast: 0.035, ocean: 0,
    };
    const tree = !settlement && kind === 'ground' && this.hash(x, z, 61) < treeDensity[biome];
    const shade = 0.88 + this.hash(x, z, 72) * 0.24;
    let feature: Feature | null = null;
    let label: string | null = null;
    let facing = 0;
    if (water && pond?.falls && kind === 'water' && x === Math.floor(pond.x) && z === Math.floor(pond.z - pond.radius + 1.2)) feature = 'falls';
    if (!water && !settlement && !road && !tree && kind === 'ground' && distFromSpawn > 12 && ((x + z) & 1) === 0) {
      const roll = this.hash(x, z, 501);
      let total = 0;
      for (const [candidate, chance] of FEATURE_TABLE[biome] ?? []) {
        total += chance;
        if (roll < total) { feature = candidate; break; }
      }
      if (feature) facing = this.hash(x, z, 502) * Math.PI * 2;
    }
    // Town furniture: benches along the main street and a well in a back yard.
    const home = this.settlementAtGrid(Math.round(x / REGION_SIZE), Math.round(z / REGION_SIZE));
    if (settlement && !building && kind === 'ground') {
      const f = settlement.kind === 'city' ? 8 : 9;
      const dx = x - settlement.x, dz = z - settlement.z;
      if ((dx === f && dz === -2) || (dx === -f && dz === 2)) { feature = 'bench'; facing = dz < 0 ? Math.PI : 0; }
      else if (dx === -f && dz === -f) feature = 'well';
    }
    // Signposts beside each road into a settlement.
    if (!settlement && home && !water && !building) {
      const edge = home.radius + 3;
      const nx = Math.round(home.x + Math.sin(z * 0.025) * 2) + 2, sx = Math.round(home.x + Math.sin(z * 0.025) * 2) - 2;
      const ez = Math.round(home.z + Math.sin(x * 0.025) * 2) - 2, wz = Math.round(home.z + Math.sin(x * 0.025) * 2) + 2;
      if ((z === home.z - edge && x === nx) || (z === home.z + edge && x === sx) || (x === home.x + edge && z === ez) || (x === home.x - edge && z === wz)) {
        feature = 'signpost';
        label = home.name;
        facing = Math.atan2(home.x - x, home.z - z);
      }
    }
    return { kind, biome, island, shade, tree, building, settlement, feature, obstacle: feature !== null && OBSTACLES.has(feature), label, facing };
  }
}
