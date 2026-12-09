/**
 * Town and city street plans. Everything here is in settlement-local tile
 * coordinates (0, 0 is the settlement's centre tile; north is −z).
 * Node-safe: no Three.js.
 */

/** An axis-aligned block of tiles, inclusive on both ends. */
export interface Rect { x0: number; x1: number; z0: number; z1: number }

export type TownStyle = 'crossroads' | 'green' | 'highstreet' | 'stagger' | 'grid' | 'square';

export interface TownRiver {
  /** 'x': the stream flows east–west; 'z': north–south. */
  axis: 'x' | 'z';
  /** Sideways distance of the stream's centre line from the town centre. */
  offset: number;
  /** How far the stream runs either side of the centre before ending in a pond. */
  reach: number;
  phase: number;
}

export interface TownLayout {
  style: TownStyle;
  streets: Rect[];
  /** A village green: lawn and trees, crossed by footpaths. */
  green: Rect | null;
  /** Where the regional roads meet the town edge, as sideways offsets (n/s along x, e/w along z). */
  entries: { n: number; s: number; e: number; w: number };
  river: TownRiver | null;
  church: boolean;
  windmill: boolean;
}

export const rect = (x0: number, x1: number, z0: number, z1: number): Rect => ({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) });
export const inRect = (r: Rect, x: number, z: number) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
const swap = (r: Rect): Rect => ({ x0: r.z0, x1: r.z1, z0: r.x0, z1: r.x1 });

/** Pick a street plan. `roll(salt)` returns a stable random number in [0, 1). */
export function planLayout(kind: 'town' | 'city', radius: number, roll: (salt: number) => number, spawn: boolean): TownLayout {
  const e = radius + 2; // streets run just past the edge to meet the roads
  const streets: Rect[] = [];
  let green: Rect | null = null;
  const entries = { n: 0, s: 0, e: 0, w: 0 };
  let style: TownStyle;
  if (kind === 'city') {
    style = roll(1) < 0.55 ? 'grid' : 'square';
    streets.push(rect(-e, e, -1, 1), rect(-1, 1, -e, e));
    if (style === 'grid') {
      for (const k of [-12, 12]) streets.push(rect(-18, 18, k - 1, k + 1), rect(k - 1, k + 1, -18, 18));
    } else {
      // A grand square in the middle, ringed by a boulevard.
      streets.push(rect(-6, 6, -6, 6));
      for (const k of [-15, 15]) streets.push(rect(-16, 16, k - 1, k + 1), rect(k - 1, k + 1, -16, 16));
    }
  } else {
    const r = roll(1);
    style = spawn ? 'crossroads' : r < 0.25 ? 'crossroads' : r < 0.5 ? 'green' : r < 0.75 ? 'highstreet' : 'stagger';
    if (style === 'crossroads') {
      streets.push(rect(-e, e, -1, 1), rect(-1, 1, -e, e));
    } else if (style === 'green') {
      const g = 7;
      streets.push(
        rect(-g - 1, g + 1, -g - 1, -g + 1), rect(-g - 1, g + 1, g - 1, g + 1),
        rect(-g - 1, -g + 1, -g - 1, g + 1), rect(g - 1, g + 1, -g - 1, g + 1),
        rect(g + 2, e, -1, 1), rect(-e, -g - 2, -1, 1), rect(-1, 1, g + 2, e), rect(-1, 1, -e, -g - 2),
        // Footpaths across the green, meeting at the well.
        rect(-g + 2, g - 2, 0, 0), rect(0, 0, -g + 2, g - 2),
      );
      green = rect(-g + 2, g - 2, -g + 2, g - 2);
    } else {
      // Built east–west, then possibly turned north–south.
      const turn = roll(2) < 0.5;
      const local: Rect[] = [];
      if (style === 'highstreet') {
        local.push(rect(-e, e, -1, 1), rect(-1, 1, -e, e));
        const sides = roll(3) < 0.5 ? [-10, 10] : [roll(4) < 0.5 ? -10 : 10];
        for (const k of sides) local.push(rect(-13, 13, k - 1, k + 1));
      } else {
        // Staggered crossroads: the north and south roads join the main street at different points.
        const o = 5 + Math.floor(roll(3) * 4), sign = roll(4) < 0.5 ? -1 : 1;
        const north = o * sign, south = -(o - 1 + Math.floor(roll(5) * 3)) * sign;
        local.push(rect(-e, e, -1, 1), rect(north - 1, north + 1, -e, -2), rect(south - 1, south + 1, 2, e));
        if (turn) { entries.w = north; entries.e = south; } else { entries.n = north; entries.s = south; }
      }
      for (const r of local) streets.push(turn ? swap(r) : r);
    }
  }
  let river: TownRiver | null = null;
  if (kind === 'town' && !spawn && roll(6) < 0.3) {
    const axis: 'x' | 'z' = roll(7) < 0.5 ? 'x' : 'z';
    // Choose a line clear of any street running the same way (crossing streets become bridges).
    const candidates = [9, -9, 11, -11, 13, -13, 6, -6].map((v, i) => (roll(8 + i) < 0.5 ? v : -v));
    for (const offset of candidates) {
      const clear = streets.every((s) => {
        const parallel = axis === 'x' ? s.x1 - s.x0 > s.z1 - s.z0 : s.z1 - s.z0 > s.x1 - s.x0;
        if (!parallel) return true;
        const lo = axis === 'x' ? s.z0 : s.x0, hi = axis === 'x' ? s.z1 : s.x1;
        return hi < offset - 3 || lo > offset + 3;
      }) && (!green || (axis === 'x' ? offset > green.z1 + 3 || offset < green.z0 - 3 : offset > green.x1 + 3 || offset < green.x0 - 3));
      if (clear) { river = { axis, offset, reach: radius + 11, phase: roll(20) * 6.28 }; break; }
    }
  }
  return { style, streets, green, entries, river, church: kind === 'town' && !spawn && roll(21) < 0.5, windmill: kind === 'town' && (spawn || roll(22) < 0.4) };
}

/** Centre line of a town stream, and whether (dx, dz) lies in the stream or its end ponds. */
export function riverAt(river: TownRiver, dx: number, dz: number, wobble: number): boolean {
  const along = river.axis === 'x' ? dx : dz;
  const across = river.axis === 'x' ? dz : dx;
  const reach = river.reach;
  if (Math.abs(along) > reach + 6) return false;
  const centre = river.offset + Math.sin(along * 0.17 + river.phase) * 0.9;
  if (Math.abs(along) <= reach && Math.abs(across - centre) < 1.5) return true;
  const pondCentre = river.offset + Math.sin(Math.sign(along) * reach * 0.17 + river.phase) * 0.9;
  return Math.hypot(Math.abs(along) - reach - 1.5, across - pondCentre) < 4 + wobble;
}

export interface Lot { x: number; z: number; facing: 0 | 1 | 2 | 3 }

/**
 * Candidate building plots along every street: 4 tiles back from the kerb on
 * either side, door facing the street, nearest the centre first.
 */
export function lotCandidates(layout: TownLayout, radius: number, jitter: (x: number, z: number) => number): Lot[] {
  const lots: Lot[] = [];
  const seen = new Set<string>();
  for (const s of layout.streets) {
    if (s.x0 === s.x1 || s.z0 === s.z1) continue; // footpaths
    const alongX = s.x1 - s.x0 >= s.z1 - s.z0;
    if (alongX) for (let x = s.x0; x <= s.x1; x++) {
      for (const [z, facing] of [[s.z0 - 4, 0], [s.z1 + 4, 2]] as const) push(x, z, facing);
    } else for (let z = s.z0; z <= s.z1; z++) {
      for (const [x, facing] of [[s.x0 - 4, 1], [s.x1 + 4, 3]] as const) push(x, z, facing);
    }
  }
  function push(x: number, z: number, facing: Lot['facing']) {
    const key = `${x},${z},${facing}`;
    if (seen.has(key) || Math.hypot(x, z) > radius - 1.5) return;
    seen.add(key);
    lots.push({ x, z, facing });
  }
  return lots.sort((a, b) => Math.hypot(a.x, a.z) + jitter(a.x, a.z) * 3 - (Math.hypot(b.x, b.z) + jitter(b.x, b.z) * 3));
}
