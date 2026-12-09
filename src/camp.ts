// The player's camp: tent, campfire, camping chair and table. Pure rules here (Node-safe); view.ts draws it.
import type { World } from './world';

export interface Camp {
  x: number;
  z: number;
  /** Direction the tent door faces, as a heading: the door looks along (sin h, cos h). */
  heading: number;
}

export const CAMP_KIT_PRICE = 1800;
/** How far you may wander from a pitched tent. */
export const CAMP_LEASH = 80;
/** Real seconds per hit point restored while resting at the camp's healing table. */
export const CAMP_HEAL_SECONDS = 30;

/** Camp props in the tent's own frame (metres, door towards +z). */
export const CAMP_LAYOUT = {
  // The fire sits off to one side so the walk up to the door stays clear.
  fire: [1.35, 2.85] as const,
  chair: [2.45, 3.55] as const,
  table: [-1.7, 2.1] as const,
  /** The camping backpack by the door: use it to pack the camp away. */
  pack: [0.95, 1.55] as const,
};

export function toLocal(camp: Camp, x: number, z: number): [number, number] {
  const dx = x - camp.x, dz = z - camp.z;
  const s = Math.sin(camp.heading), c = Math.cos(camp.heading);
  // Local +z is the door direction (s, c); local +x is (c, -s).
  return [dx * c - dz * s, dx * s + dz * c];
}

export function toWorld(camp: Camp, lx: number, lz: number): [number, number] {
  const s = Math.sin(camp.heading), c = Math.cos(camp.heading);
  return [camp.x + lx * c + lz * s, camp.z - lx * s + lz * c];
}

/** True if a point is inside the tent walls or one of the props. */
export function campBlocks(camp: Camp, x: number, z: number): boolean {
  const [lx, lz] = toLocal(camp, x, z);
  if (Math.abs(lx) < 1.35 && lz > -1.5 && lz < 1.2) return true;
  if (Math.hypot(lx - CAMP_LAYOUT.fire[0], lz - CAMP_LAYOUT.fire[1]) < 0.6) return true;
  if (Math.abs(lx - CAMP_LAYOUT.table[0]) < 0.55 && Math.abs(lz - CAMP_LAYOUT.table[1]) < 0.4) return true;
  if (Math.hypot(lx - CAMP_LAYOUT.chair[0], lz - CAMP_LAYOUT.chair[1]) < 0.32) return true;
  if (Math.hypot(lx - CAMP_LAYOUT.pack[0], lz - CAMP_LAYOUT.pack[1]) < 0.3) return true;
  return false;
}

/** Walking from (x, z) to (nx, nz) steps in through the tent's door flap. */
export function entersTent(camp: Camp, x: number, z: number, nx: number, nz: number): boolean {
  const [lx, lz] = toLocal(camp, x, z);
  const [, nlz] = toLocal(camp, nx, nz);
  return Math.abs(lx) < 0.6 && lz >= 1.15 && lz <= 2.0 && nlz < 1.22 && nlz < lz;
}

/** Where you stand when you come out of the tent. */
export function tentDoorstep(camp: Camp): { x: number; z: number; heading: number } {
  const [x, z] = toWorld(camp, 0, 1.75);
  return { x, z, heading: camp.heading };
}

export function nearChair(camp: Camp, x: number, z: number): boolean {
  const [lx, lz] = toLocal(camp, x, z);
  return Math.hypot(lx - CAMP_LAYOUT.chair[0], lz - CAMP_LAYOUT.chair[1]) < 1.0;
}

export function nearPack(camp: Camp, x: number, z: number): boolean {
  const [lx, lz] = toLocal(camp, x, z);
  return Math.hypot(lx - CAMP_LAYOUT.pack[0], lz - CAMP_LAYOUT.pack[1]) < 0.95;
}

/** Points that must be on clear ground: the tent's floor and each prop, in the tent's frame. */
function footprint(): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  for (let lx = -1.35; lx <= 1.36; lx += 0.45) for (let lz = -1.5; lz <= 2.41; lz += 0.45) points.push([lx, lz]);
  for (const [px, pz] of [CAMP_LAYOUT.fire, CAMP_LAYOUT.chair, CAMP_LAYOUT.table]) {
    for (const [ox, oz] of [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]]) points.push([px + ox, pz + oz]);
  }
  // The doorway, so you can always walk in.
  points.push([0, 1.8], [0, 2.4]);
  return points;
}
const FOOTPRINT = footprint();

/**
 * Why a camp can't be pitched at this spot, or null if it's fine.
 * The tent and its props need ordinary open ground: not in towns or cities, not on roads or bridges,
 * not in water, not in tall grass, and not on top of trees, rocks or other scenery.
 */
export function campSiteProblem(world: World, camp: Camp): string | null {
  const seen = new Set<string>();
  for (const [lx, lz] of FOOTPRINT) {
    const [wx, wz] = toWorld(camp, lx, lz);
    const tx = Math.floor(wx), tz = Math.floor(wz);
    const key = `${tx},${tz}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const tile = world.tile(tx, tz);
    if (tile.settlement) return 'Tents can only be pitched out in the wild, not in towns or cities.';
    if (tile.kind === 'road' || tile.kind === 'bridge' || tile.kind === 'plaza') return 'You can\'t pitch a tent on a road.';
    if (tile.kind === 'water') return 'That\'s too close to the water to pitch a tent.';
    if (tile.tree || tile.feature || tile.obstacle || tile.building) return 'There isn\'t enough clear space here. Try a more open spot.';
  }
  // Keep clear of windmills (their sails sweep well beyond the base).
  const [cx, cz] = toWorld(camp, 0.4, 1.0);
  for (let dz = -6; dz <= 6; dz += 2) for (let dx = -6; dx <= 6; dx += 2) {
    const f = world.tile(Math.floor(cx + dx), Math.floor(cz + dz)).feature;
    if (f === 'windmill' || f === 'millbase') return 'That\'s too close to the windmill. Try a little further away.';
  }
  // Tents need fairly level ground.
  let low = Infinity, high = -Infinity;
  for (const [lx, lz] of [[-1.35, -1.5], [1.35, -1.5], [-1.35, 2.4], [1.35, 2.4], [1.35, 2.85], [-1.7, 2.1], [2.45, 3.55]] as const) {
    const [wx, wz] = toWorld(camp, lx, lz);
    const e = world.naturalElevation(wx, wz);
    low = Math.min(low, e); high = Math.max(high, e);
  }
  // Sloping ground is levelled into a little terrace; only real hillsides are too steep.
  if (high - low > 3.2) return 'The hillside\'s too steep here. Find a gentler slope for your tent.';
  return null;
}

/**
 * Find a tent spot near the trainer: straight ahead first, then a little further, then off to either side.
 * The door always faces back towards the trainer. Returns the first good spot, or the reason the
 * straight-ahead spot doesn't work.
 */
export function findCampSite(world: World, x: number, z: number, heading: number): Camp | string {
  let first: string | null = null;
  for (const turn of [0, 0.25, -0.25, 0.5, -0.5, 0.75, -0.75, 1, -1, 1.5, -1.5, 2]) {
    for (const distance of [5.2, 6.2, 4.6, 7.2, 8.4]) {
      const h = heading + turn * Math.PI / 2;
      const camp = campAt(x + Math.sin(h) * distance, z + Math.cos(h) * distance, h + Math.PI);
      const problem = campSiteProblem(world, camp);
      if (!problem) return camp;
      first ??= problem;
    }
  }
  return first ?? 'There isn\'t enough clear space here.';
}

function campAt(x: number, z: number, doorHeading: number): Camp {
  // Square the tent to the nearest of the four directions so it sits neatly with the world.
  const quarter = Math.round(doorHeading / (Math.PI / 2)) * (Math.PI / 2);
  return { x, z, heading: ((quarter % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) };
}

/** The straight-ahead tent spot (used by tests). */
export function campInFront(x: number, z: number, heading: number): Camp {
  return campAt(x + Math.sin(heading) * 5.2, z + Math.cos(heading) * 5.2, heading + Math.PI);
}

/** The patch of ground a camp levels: centred on the tent, chair, table and fire. */
export function campPad(camp: Camp): { x: number; z: number; radius: number } {
  const [x, z] = toWorld(camp, 0.4, 1.0);
  return { x, z, radius: 3.5 };
}
