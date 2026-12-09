import * as THREE from 'three';
import { CHUNK_SIZE, doorDirection, type Biome, type Tile, type World } from '../world';
import { fbm, valueNoise } from './noise';

export const WATER_LEVEL = -0.2;
export const RES = CHUNK_SIZE * 2; // half-tile vertex spacing
const MARGIN = 3;
const SPAN = CHUNK_SIZE + MARGIN * 2;

export const GROUND_COLOURS: Record<Biome, number> = {
  grassland: 0x58a836, meadow: 0x6cb540, forest: 0x4c9838, jungle: 0x3a8c3c, mountain: 0x8f9f72,
  desert: 0xeacf92, swamp: 0x728b4f, tundra: 0xe9f2f3, savanna: 0xd0c16b, coast: 0xecdba3,
  river: 0x58a836, ocean: 0xecdba3,
};

export const TALL_GRASS_COLOURS: Record<Biome, number> = {
  grassland: 0x2f8f2c, meadow: 0x45a532, forest: 0x267a2c, jungle: 0x1f7a33, mountain: 0x4f8a3e,
  desert: 0xc9aa55, swamp: 0x5b8338, tundra: 0xc6dde2, savanna: 0xcdb24a, coast: 0xa8bb56,
  river: 0x2f8f2c, ocean: 0xa8bb56,
};

const RELIEF: Record<Biome, number> = {
  grassland: 0.22, meadow: 0.16, forest: 0.34, jungle: 0.3, mountain: 1.25, desert: 0.42,
  swamp: 0.08, tundra: 0.55, savanna: 0.2, coast: 0.12, river: 0.12, ocean: 0.1,
};

export interface TileInfo {
  tile: Tile;
  water: boolean;
  deep: boolean;
  /** For water: Chebyshev distance to the nearest land tile (1–4). */
  depth: number;
  shore: boolean;
  path: boolean;
  /** Tall grass flattened under the player's camp. */
  trampled: boolean;
}

export interface ChunkTerrain {
  geometry: THREE.BufferGeometry;
  water: THREE.BufferGeometry | null;
  heights: Float32Array;
  originX: number;
  originZ: number;
  info(x: number, z: number): TileInfo;
}

/** Bilinear height lookup inside one chunk's half-tile height grid. */
export function heightIn(terrain: ChunkTerrain, x: number, z: number): number {
  const gx = Math.max(0, Math.min(RES - 0.0001, (x - terrain.originX) * 2));
  const gz = Math.max(0, Math.min(RES - 0.0001, (z - terrain.originZ) * 2));
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const row = RES + 1;
  const h = terrain.heights;
  const a = h[iz * row + ix], b = h[iz * row + ix + 1], c = h[(iz + 1) * row + ix], d = h[(iz + 1) * row + ix + 1];
  return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz;
}

const scratch = new THREE.Color();
const mixColour = new THREE.Color();

function tileColour(info: TileInfo, out: THREE.Color, x: number, z: number): THREE.Color {
  const { tile } = info;
  if (info.water) {
    out.setHex(0xdccb92).lerp(mixColour.setHex(0x2b6d78), Math.min(1, (info.depth - 1) / 2.5));
    return out;
  }
  // Packed-earth routes; smooth grey streets in towns and cities, edged with warm kerbs (see buildTerrain).
  if (tile.kind === 'road') return out.setHex(0xc48d55);
  if (tile.kind === 'plaza' || info.path) return out.setHex(tile.settlement?.kind === 'city' ? 0x6f6e73 : 0x9b9794);
  if (tile.settlement?.kind === 'city' && tile.kind === 'ground') return out.setHex(0x948f86);
  out.setHex(GROUND_COLOURS[tile.biome]);
  if (tile.kind === 'grass' && !info.trampled) out.multiplyScalar(0.72).lerp(mixColour.setHex(TALL_GRASS_COLOURS[tile.biome]), 0.35);
  if (tile.settlement && tile.kind === 'ground' && tile.biome !== 'desert' && tile.biome !== 'tundra') out.lerp(mixColour.setHex(0x55a535), 0.45);
  if (info.shore) {
    const shoreHex = tile.biome === 'swamp' ? 0x7c7752 : tile.biome === 'tundra' ? 0xdfe6e2 : tile.biome === 'coast' || tile.biome === 'desert' ? 0xf0e0ac : 0xd9cf98;
    out.lerp(mixColour.setHex(shoreHex), tile.biome === 'coast' ? 0.85 : 0.5);
  }
  // Large, soft hue drift keeps open fields from looking flat.
  const drift = valueNoise(x * 0.045, z * 0.045, 7);
  if (tile.biome !== 'tundra' && tile.biome !== 'desert') {
    out.lerp(mixColour.setHex(0x9cc944), Math.max(0, drift - 0.55) * 0.5);
    out.lerp(mixColour.setHex(0x3f8a2e), Math.max(0, 0.42 - drift) * 0.55);
  }
  return out;
}

export function buildTerrain(world: World, cx: number, cz: number): ChunkTerrain {
  const originX = cx * CHUNK_SIZE, originZ = cz * CHUNK_SIZE;
  const tiles: Tile[] = new Array(SPAN * SPAN);
  for (let lz = 0; lz < SPAN; lz++) for (let lx = 0; lx < SPAN; lx++) {
    tiles[lz * SPAN + lx] = world.tile(originX + lx - MARGIN, originZ + lz - MARGIN);
  }
  const tileAt = (x: number, z: number): Tile => {
    const lx = x - originX + MARGIN, lz = z - originZ + MARGIN;
    if (lx < 0 || lz < 0 || lx >= SPAN || lz >= SPAN) return world.tile(x, z);
    return tiles[lz * SPAN + lx];
  };
  const isWater = (t: Tile) => t.kind === 'water' || t.kind === 'bridge';

  // Paths from each door to the street.
  const paths = new Set<string>();
  const seen = new Set<string>();
  for (const t of tiles) {
    if (!t.settlement) continue;
    const key = `${t.settlement.x},${t.settlement.z}`;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const b of world.buildings(t.settlement)) {
      // Lay the garden path from the front door out to the street, whichever way the door faces.
      const [fx, fz] = doorDirection(b);
      for (let k = 2; k <= 9; k++) {
        const tx = b.x + fx * k, tz = b.z + fz * k;
        if (world.tile(tx, tz).kind === 'plaza') break;
        paths.add(`${tx},${tz}`);
      }
    }
  }

  const infoCache = new Map<number, TileInfo>();
  const info = (x: number, z: number): TileInfo => {
    const key = (x - originX + 64) * 4096 + (z - originZ + 64);
    let cached = infoCache.get(key);
    if (cached) return cached;
    const tile = tileAt(x, z);
    const water = isWater(tile);
    let deep = false, shore = false, depth = 0;
    if (water) {
      depth = 4;
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
        if (!isWater(tileAt(x + dx, z + dz))) depth = Math.min(depth, Math.max(Math.abs(dx), Math.abs(dz)));
      }
      deep = depth >= 3;
    } else {
      shore = isWater(tileAt(x + 1, z)) || isWater(tileAt(x - 1, z)) || isWater(tileAt(x, z + 1)) || isWater(tileAt(x, z - 1));
    }
    cached = { tile, water, deep, depth, shore, path: paths.has(`${x},${z}`) && !tile.building, trampled: tile.kind === 'grass' && world.onPad(x + 0.5, z + 0.5) };
    infoCache.set(key, cached);
    return cached;
  };

  const row = RES + 1;
  const count = row * row;
  const positions = new Float32Array(count * 3);
  const colours = new Float32Array(count * 3);
  const surfaces = new Float32Array(count * 3);
  const heights = new Float32Array(count);
  const lifts = new Float32Array(count);
  const covering = (half: number, base: number): number[] => half % 2 === 0 ? [base + half / 2 - 1, base + half / 2] : [base + (half - 1) / 2];
  const sum = new THREE.Color();
  for (let j = 0; j <= RES; j++) for (let i = 0; i <= RES; i++) {
    const x = originX + i / 2, z = originZ + j / 2;
    const xs = covering(i, originX), zs = covering(j, originZ);
    let base = 0, relief = 0, n = 0, natural = 0, cobble = 0, dirt = 0, flat = 0;
    sum.setRGB(0, 0, 0);
    for (const tz of zs) for (const tx of xs) {
      const tileInfo = info(tx, tz);
      const t = tileInfo.tile;
      base += tileInfo.water ? -0.62 - 0.28 * Math.min(3, tileInfo.depth - 1) : 0.05;
      relief += tileInfo.water ? 0 : RELIEF[t.biome] * (t.settlement ? 0.08 : t.kind === 'road' ? 0.3 : 1);
      flat += t.settlement || t.kind === 'road' ? 1 : 0;
      tileColour(tileInfo, scratch, tx, tz);
      sum.r += scratch.r; sum.g += scratch.g; sum.b += scratch.b;
      if (t.kind === 'road') dirt++; else if (t.kind === 'plaza' || tileInfo.path || (t.settlement?.kind === 'city' && t.kind === 'ground')) cobble++; else natural++;
      n++;
    }
    base /= n; relief /= n; flat /= n;
    const lift = Math.max(0, fbm(x * 0.07, z * 0.07, 3) * 1.55 - 0.45);
    let h = base + relief * lift;
    // Hills, mountains and valleys (zero at the water's edge and in towns).
    const lifted = base > -0.3 ? world.elevation(x, z) * Math.min(1, (base + 0.3) / 0.35) : 0;
    h += lifted;
    lifts[j * row + i] = flat > 0 ? 0 : lifted;
    // Wobble the waterline so coasts do not follow the tile grid.
    if (base < 0.0 && base > -0.75) h += (valueNoise(x * 0.55, z * 0.55, 13) - 0.5) * 0.42 + (valueNoise(x * 1.7, z * 1.7, 14) - 0.5) * 0.12;
    if (base > -0.1) h += (valueNoise(x * 0.9, z * 0.9, 5) - 0.5) * 0.05 * (1 - flat);
    heights[j * row + i] = h;
    const index = j * row + i;
    positions[index * 3] = x;
    positions[index * 3 + 1] = h;
    positions[index * 3 + 2] = z;
    const shade = 0.93 + valueNoise(x * 0.6, z * 0.6, 9) * 0.12;
    sum.multiplyScalar(1 / n);
    // A warm earth kerb where streets and paths meet grass, like a tidy flower-bed edge.
    if (natural > 0 && cobble > 0) sum.lerp(mixColour.setHex(0xc98244), 0.75);
    else if (natural > 0 && dirt > 0) sum.lerp(mixColour.setHex(0xa8743e), 0.35);
    colours[index * 3] = sum.r * shade;
    colours[index * 3 + 1] = sum.g * shade;
    colours[index * 3 + 2] = sum.b * shade;
    surfaces[index * 3] = natural / n;
    surfaces[index * 3 + 1] = cobble / n;
    surfaces[index * 3 + 2] = dirt / n;
  }
  // Steep hillsides show bare rock; high peaks get snow caps.
  const rock = new THREE.Color(0x8a8378), snow = new THREE.Color(0xf4f6f8), tint = new THREE.Color();
  for (let j = 0; j <= RES; j++) for (let i = 0; i <= RES; i++) {
    const k = j * row + i, lift = lifts[k];
    if (lift < 0.6) continue;
    const hx = heights[j * row + Math.min(RES, i + 1)] - heights[j * row + Math.max(0, i - 1)];
    const hz = heights[Math.min(RES, j + 1) * row + i] - heights[Math.max(0, j - 1) * row + i];
    const slope = Math.hypot(hx, hz) / (i > 0 && i < RES ? 1 : 0.5);
    const rocky = Math.min(1, Math.max(0, (slope - 0.55) * 1.6) + Math.max(0, (lift - 8) / 6));
    const snowy = Math.min(1, Math.max(0, (lift - 11.5 + valueNoise(i * 0.5 + originX, j * 0.5 + originZ, 21) * 2) / 2.5));
    tint.setRGB(colours[k * 3], colours[k * 3 + 1], colours[k * 3 + 2]).lerp(rock, rocky * 0.85).lerp(snow, snowy);
    colours[k * 3] = tint.r; colours[k * 3 + 1] = tint.g; colours[k * 3 + 2] = tint.b;
  }
  const indices: number[] = [];
  const waterIndices: number[] = [];
  for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) {
    const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
    // Alternate the diagonal so slopes do not streak in one direction.
    if ((i + j) % 2) indices.push(a, c, b, b, c, d); else indices.push(a, c, d, a, d, b);
    if (Math.min(heights[a], heights[b], heights[c], heights[d]) < WATER_LEVEL + 0.03) waterIndices.push(a, c, b, b, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geometry.setAttribute('surface', new THREE.BufferAttribute(surfaces, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  let water: THREE.BufferGeometry | null = null;
  if (waterIndices.length) {
    const wp = new Float32Array(count * 3);
    const depth = new Float32Array(count);
    for (let k = 0; k < count; k++) {
      wp[k * 3] = positions[k * 3];
      wp[k * 3 + 1] = WATER_LEVEL;
      wp[k * 3 + 2] = positions[k * 3 + 2];
      depth[k] = WATER_LEVEL - heights[k];
    }
    water = new THREE.BufferGeometry();
    water.setAttribute('position', new THREE.BufferAttribute(wp, 3));
    water.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
    water.setIndex(waterIndices);
    water.computeBoundingSphere();
  }
  return { geometry, water, heights, originX, originZ, info };
}
