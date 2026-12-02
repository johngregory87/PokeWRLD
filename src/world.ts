export const CHUNK_SIZE = 24;
const REGION_SIZE = 96;

export type TileKind = 'water' | 'grass' | 'ground' | 'road' | 'bridge' | 'plaza';
export type Biome = 'plains' | 'forest' | 'hills' | 'wetland' | 'coast' | 'ocean';
export type BuildingKind = 'centre' | 'shop' | 'house';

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
}

export interface Tile {
  kind: TileKind;
  biome: Biome;
  shade: number;
  tree: boolean;
  building: Building | null;
  settlement: Settlement | null;
}

function stringSeed(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export class World {
  readonly seed: string;
  private readonly seedNumber: number;
  private readonly settlementCache = new Map<string, Settlement | null>();
  private readonly buildingCache = new Map<string, Building[]>();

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

  private settlementAtGrid(gx: number, gz: number): Settlement | null {
    const key = `${gx},${gz}`;
    if (this.settlementCache.has(key)) return this.settlementCache.get(key)!;
    const roll = this.hash(gx, gz, 81);
    let result: Settlement | null = null;
    if ((gx === 0 && gz === 0) || roll < 0.37) {
      const kind = gx === 0 && gz === 0 ? 'town' : this.hash(gx, gz, 82) < 0.12 ? 'city' : 'town';
      const syllables = ['Ash', 'Brook', 'Cedar', 'Dawn', 'Elm', 'Fern', 'Gold', 'Harbor', 'Ivy', 'Juniper', 'Moss', 'Oak', 'Pine', 'River', 'Stone', 'Willow'];
      const a = syllables[Math.floor(this.hash(gx, gz, 83) * syllables.length)];
      const b = ['ford', 'vale', 'haven', 'wick', 'mere', 'field'][Math.floor(this.hash(gx, gz, 84) * 6)];
      result = { x: gx === 0 ? 0 : gx * REGION_SIZE, z: gz === 0 ? 0 : gz * REGION_SIZE, kind, name: gx === 0 && gz === 0 ? 'Firstfield' : a + b, radius: kind === 'city' ? 20 : 13 };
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

  buildings(settlement: Settlement): Building[] {
    const key = `${settlement.x},${settlement.z}`;
    const cached = this.buildingCache.get(key);
    if (cached) return cached;
    const coordinates = settlement.kind === 'city' ? [-16, -10, -4, 4, 10, 16] : [-10, -5, 5, 10];
    const serviceOffset = settlement.kind === 'city' ? 4 : 5;
    const buildings: Building[] = [];
    for (const dx of coordinates) {
      for (const dz of coordinates) {
        if (Math.hypot(dx, dz) > settlement.radius - 1) continue;
        if (Math.abs(dx) < 4 || Math.abs(dz) < 4) continue;
        const kind: BuildingKind = dz === -serviceOffset && dx === -serviceOffset ? 'centre' : dz === -serviceOffset && dx === serviceOffset ? 'shop' : 'house';
        const roll = this.hash(settlement.x + dx, settlement.z + dz, 91);
        if (kind === 'house' && roll < (settlement.kind === 'city' ? 0.12 : 0.32)) continue;
        buildings.push({ x: settlement.x + dx, z: settlement.z + dz, kind, width: 3, depth: 3 });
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

  tile(x: number, z: number): Tile {
    const settlement = this.settlementNear(x, z);
    const building = settlement ? this.buildingAt(x, z) : null;
    const shore = this.fractal(x * 0.006, z * 0.006, 11);
    const moisture = this.fractal(x * 0.018, z * 0.018, 24);
    const ridge = this.fractal(x * 0.012, z * 0.012, 37);
    const distFromSpawn = Math.hypot(x, z);
    const regionX = Math.round(x / REGION_SIZE) * REGION_SIZE;
    const regionZ = Math.round(z / REGION_SIZE) * REGION_SIZE;
    const meadow = Math.hypot(x - (regionX - 23), z - (regionZ - 17)) < 6;
    const lakeX = Math.round(x / REGION_SIZE) * REGION_SIZE + 33;
    const lakeZ = Math.round(z / REGION_SIZE) * REGION_SIZE + 13;
    const lake = Math.hypot(x - lakeX, z - lakeZ) < 7 + this.noise(x * 0.15, z * 0.15, 19) * 3;
    const riverX = 58 + Math.sin(z * 0.028) * 13 + (this.noise(x * 0.012, z * 0.012, 25) - 0.5) * 12;
    const river = Math.abs(x - riverX) < 2.2;
    const ocean = shore < 0.35 && distFromSpawn > 30;
    const water = !settlement && !meadow && (lake || river || ocean) && distFromSpawn > 13;
    const roadX = Math.abs(x - Math.round(x / REGION_SIZE) * REGION_SIZE - Math.sin(z * 0.025) * 2) < 1.15;
    const roadZ = Math.abs(z - Math.round(z / REGION_SIZE) * REGION_SIZE - Math.sin(x * 0.025) * 2) < 1.15;
    const road = roadX || roadZ;
    let biome: Biome = water ? ocean ? 'ocean' : 'wetland' : ridge > 0.66 ? 'hills' : moisture > 0.62 ? 'forest' : moisture < 0.38 ? 'plains' : 'coast';
    if (!water && moisture > 0.52 && ridge < 0.48) biome = 'wetland';
    let kind: TileKind = water ? 'water' : 'ground';
    if (road) kind = water ? 'bridge' : 'road';
    if (settlement) kind = Math.abs(x - settlement.x) < 2 || Math.abs(z - settlement.z) < 2 ? 'plaza' : 'ground';
    if (!water && !settlement && !road && this.fractal(x * 0.09, z * 0.09, 53) > 0.5 && this.hash(x, z, 54) > 0.16) kind = 'grass';
    if (meadow && !settlement) kind = 'grass';
    const tree = !settlement && kind === 'ground' && (biome === 'forest' ? this.hash(x, z, 61) < 0.17 : this.hash(x, z, 61) < 0.035);
    const shade = 0.88 + this.hash(x, z, 72) * 0.24;
    return { kind, biome, shade, tree, building, settlement };
  }
}
