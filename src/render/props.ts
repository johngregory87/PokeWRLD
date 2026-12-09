import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from './noise';

const tmpColour = new THREE.Color();
const lowColour = new THREE.Color();
const highColour = new THREE.Color();

interface Paint {
  colour: number;
  /** Optional vertical gradient: colour at y0 → top at y1 (world-space within the prop). */
  top?: number;
  y0?: number;
  y1?: number;
  jitter?: number;
  seed?: number;
}

/** Bake vertex colours into a primitive and strip attributes merge does not need. */
function paint(geometry: THREE.BufferGeometry, options: Paint): THREE.BufferGeometry {
  let geo = geometry.index ? geometry.toNonIndexed() : geometry;
  geo.deleteAttribute('uv');
  const position = geo.getAttribute('position');
  const colours = new Float32Array(position.count * 3);
  const random = rng(options.seed ?? 7);
  lowColour.setHex(options.colour);
  highColour.setHex(options.top ?? options.colour);
  const y0 = options.y0 ?? 0, y1 = options.y1 ?? 1;
  const jitter = options.jitter ?? 0.06;
  // Jitter per face so facets read as painted strokes.
  for (let face = 0; face < position.count; face += 3) {
    const offset = 1 + (random() - 0.5) * 2 * jitter;
    for (let k = 0; k < 3 && face + k < position.count; k++) {
      const v = face + k;
      const t = Math.max(0, Math.min(1, (position.getY(v) - y0) / Math.max(0.0001, y1 - y0)));
      tmpColour.copy(lowColour).lerp(highColour, t).multiplyScalar(offset);
      colours[v * 3] = tmpColour.r;
      colours[v * 3 + 1] = tmpColour.g;
      colours[v * 3 + 2] = tmpColour.b;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  if (geo !== geometry) geometry.dispose();
  return geo;
}

function at(geometry: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): THREE.BufferGeometry {
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );
  geometry.applyMatrix4(matrix);
  return geometry;
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false)!;
  parts.forEach((part) => part.dispose());
  merged.computeBoundingSphere();
  return merged;
}

/** Lumpy, faceted blob for canopies and rocks. */
function blob(radius: number, detail: number, seed: number, roughness: number): THREE.BufferGeometry {
  const random = rng(seed);
  const base = mergeVertices(new THREE.IcosahedronGeometry(radius, detail).deleteAttribute('uv').deleteAttribute('normal'));
  const p = base.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(1 + (random() - 0.5) * roughness);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  base.computeVertexNormals();
  return base;
}

/** A spruce tier: a cone whose rim alternates between drooping points and tucked-in notches. */
function skirt(r: number, h: number, seed: number): THREE.BufferGeometry {
  const segments = 14;
  const g = mergeVertices(new THREE.ConeGeometry(r, h, segments, 2).deleteAttribute('uv').deleteAttribute('normal'));
  const p = g.getAttribute('position');
  const random = rng(seed);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const radial = Math.hypot(x, z);
    if (radial < 1e-4) continue;
    const k = Math.round(((Math.atan2(z, x) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2 / segments));
    const rim = y < -h / 2 + 0.01;
    const scale = rim ? (k % 2 ? 1.14 + random() * 0.06 : 0.86) : 1;
    p.setXYZ(i, x * scale, rim && k % 2 ? y - 0.08 : y, z * scale);
  }
  g.computeVertexNormals();
  return g;
}

/** Point canopy normals away from a centre so leaf clumps shade as one soft, rounded mass. */
function roundNormals(geometry: THREE.BufferGeometry, cx: number, cy: number, cz: number, amount = 0.75): THREE.BufferGeometry {
  const p = geometry.getAttribute('position');
  const n = geometry.getAttribute('normal');
  const radial = new THREE.Vector3(), own = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    radial.set(p.getX(i) - cx, (p.getY(i) - cy) * 0.8 + 0.25, p.getZ(i) - cz).normalize();
    own.fromBufferAttribute(n, i);
    own.lerp(radial, amount).normalize();
    n.setXYZ(i, own.x, own.y, own.z);
  }
  return geometry;
}

/** Tall-grass tuft: a fan of tapered blades. Greyscale gradient; tinted per instance. */
export function tuftGeometry(blades: number, height: number, spread: number, seed: number, baseShade = 0.32): THREE.BufferGeometry {
  const random = rng(seed);
  const positions: number[] = [];
  const colours: number[] = [];
  const normals: number[] = [];
  for (let b = 0; b < blades; b++) {
    const angle = (b / blades) * Math.PI * 2 + random() * 0.8;
    const h = height * (0.65 + random() * 0.45);
    const w = 0.055 + random() * 0.03;
    const lean = spread * (0.5 + random() * 0.6);
    const bx = Math.cos(angle) * 0.08 * random(), bz = Math.sin(angle) * 0.08 * random();
    const tx = bx + Math.cos(angle) * lean, tz = bz + Math.sin(angle) * lean;
    const px = -Math.sin(angle) * w, pz = Math.cos(angle) * w;
    const mx = (bx + tx) / 2 + Math.cos(angle) * lean * 0.12, mz = (bz + tz) / 2 + Math.sin(angle) * lean * 0.12;
    const quad = [
      [bx - px, 0, bz - pz, baseShade], [bx + px, 0, bz + pz, baseShade], [mx + px * 0.65, h * 0.55, mz + pz * 0.65, 0.72],
      [bx - px, 0, bz - pz, baseShade], [mx + px * 0.65, h * 0.55, mz + pz * 0.65, 0.72], [mx - px * 0.65, h * 0.55, mz - pz * 0.65, 0.72],
      [mx - px * 0.65, h * 0.55, mz - pz * 0.65, 0.72], [mx + px * 0.65, h * 0.55, mz + pz * 0.65, 0.72], [tx, h, tz, 1.08],
    ];
    const tone = 0.9 + random() * 0.2;
    for (const [x, y, z, c] of quad) {
      positions.push(x, y, z);
      colours.push(c * tone, c * tone, c * tone);
      normals.push(Math.cos(angle) * 0.25, 0.95, Math.sin(angle) * 0.25);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

/** Three small blossoms on short stems. White heads are tinted per instance. */
export function flowerGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const spots = [[0, 0.2, 0], [0.16, 0.15, 0.1], [-0.12, 0.13, 0.13]];
  for (const [x, y, z] of spots) {
    parts.push(paint(at(new THREE.IcosahedronGeometry(0.075, 0), x, y, z), { colour: 0xffffff, jitter: 0.08 }));
    parts.push(paint(at(new THREE.IcosahedronGeometry(0.03, 0), x, y + 0.055, z), { colour: 0xfff1a0, jitter: 0 }));
  }
  return merge(parts);
}

export function pebbleGeometry(): THREE.BufferGeometry {
  return merge([
    paint(at(blob(0.16, 0, 3, 0.35), 0, 0.05, 0, 0, 0, 0, 1, 0.55, 1), { colour: 0xb9b6ac }),
    paint(at(blob(0.1, 0, 5, 0.35), 0.22, 0.03, 0.1, 0, 0, 0, 1, 0.55, 1), { colour: 0xa5a299 }),
  ]);
}

export function rockGeometry(seed: number): THREE.BufferGeometry {
  return merge([
    paint(at(blob(0.62, 2, seed, 0.22), 0, 0.22, 0, 0, seed, 0, 1, 0.72, 1), { colour: 0x8c8f88, top: 0xc8c9bd, y0: -0.1, y1: 0.7, jitter: 0.03, seed }),
    paint(at(blob(0.32, 0, seed + 1, 0.4), 0.55, 0.06, 0.25, 0, 0, 0, 1, 0.7, 1), { colour: 0x8a8c85, top: 0xb5b6ab, y0: -0.1, y1: 0.3, jitter: 0.1, seed: seed + 1 }),
  ]);
}

export type TreeKind = 'broadleaf' | 'pine' | 'snowpine' | 'palm' | 'acacia' | 'willow' | 'cactus' | 'jungle';

export function treeGeometry(kind: TreeKind, seed: number): THREE.BufferGeometry {
  const random = rng(seed * 97 + 13);
  const parts: THREE.BufferGeometry[] = [];
  const trunk = (h: number, r: number, colour = 0x7a5236) => parts.push(paint(at(new THREE.CylinderGeometry(r * 0.7, r, h, 6), 0, h / 2, 0), { colour, top: 0x8f6543, y0: 0, y1: h, seed }));
  if (kind === 'broadleaf' || kind === 'jungle') {
    const big = kind === 'jungle' ? 1.25 : 1;
    trunk(1.15 * big, 0.17 * big);
    const dark = kind === 'jungle' ? 0x1f6a36 : 0x2a762c, light = kind === 'jungle' ? 0x62b44e : 0x7cc749;
    // A big, soft crown of overlapping leaf clumps, shaded as one rounded mass.
    const clumps = 6 + Math.floor(random() * 3);
    const centreY = 1.95 * big;
    for (let i = 0; i < clumps; i++) {
      const angle = (i / clumps) * Math.PI * 2 + random() * 0.6;
      const ring = i === 0 ? 0 : (0.45 + random() * 0.2) * big;
      const radius = (i === 0 ? 0.85 : 0.5 + random() * 0.18) * big;
      const y = centreY + (i === 0 ? 0.15 : (random() - 0.35) * 0.7) * big;
      const clump = paint(at(blob(radius, 2, seed + i, 0.1), Math.cos(angle) * ring, y, Math.sin(angle) * ring), { colour: dark, top: light, y0: 1.2 * big, y1: 2.85 * big, jitter: 0.025, seed: seed + i });
      parts.push(roundNormals(clump, 0, centreY, 0));
    }
  } else if (kind === 'pine' || kind === 'snowpine') {
    trunk(0.9, 0.15, 0x6a4a33);
    const tiers = [[1.0, 1.0, 0.92], [0.82, 0.92, 1.42], [0.64, 0.85, 1.9], [0.45, 0.72, 2.32], [0.26, 0.55, 2.68]];
    tiers.forEach(([r, h, y], i) => {
      const cone = at(skirt(r * 1.08, h, seed + i), 0, y, 0, 0, random() * 2);
      const tier = paint(cone, kind === 'snowpine'
        ? { colour: 0x2f6a4c, top: 0xf2f8fa, y0: y - h * 0.1, y1: y + h * 0.5, jitter: 0.02, seed: seed + i }
        : { colour: 0x1f5e3c, top: 0x4f9e58, y0: y - h / 2, y1: y + h / 2, jitter: 0.025, seed: seed + i });
      parts.push(roundNormals(tier, 0, y - h * 0.6, 0, 0.45));
    });
  } else if (kind === 'palm') {
    let x = 0, y = 0;
    const bend = 0.09 + random() * 0.05, dir = random() * Math.PI * 2;
    for (let i = 0; i < 6; i++) {
      const seg = at(new THREE.CylinderGeometry(0.11, 0.14, 0.45, 6), x, y + 0.22, 0, 0, 0, -bend * i * 0.6);
      parts.push(paint(seg, { colour: 0x9a7650, top: 0xb38d60, y0: y, y1: y + 0.45, jitter: 0.1, seed: seed + i }));
      y += 0.42; x += bend * i * 0.28;
    }
    for (let f = 0; f < 7; f++) {
      const a = (f / 7) * Math.PI * 2 + random() * 0.4;
      const frond = at(new THREE.ConeGeometry(0.28, 1.5, 4, 1), 0, 0.75, 0);
      frond.scale(1, 1, 0.25);
      frond.rotateZ(-Math.PI / 2 + 0.55);
      frond.rotateY(a);
      frond.translate(x, y + 0.05, 0);
      parts.push(paint(frond, { colour: 0x3f9a44, top: 0x7fcf55, y0: y - 0.5, y1: y + 0.4, jitter: 0.08, seed: seed + f }));
    }
    parts.push(paint(at(new THREE.IcosahedronGeometry(0.12, 0), x + 0.12, y - 0.1, 0.05), { colour: 0x6b4a2e }));
    parts.push(paint(at(new THREE.IcosahedronGeometry(0.12, 0), x - 0.08, y - 0.12, -0.1), { colour: 0x6b4a2e }));
    const merged = merge(parts);
    merged.rotateY(dir);
    return merged;
  } else if (kind === 'acacia') {
    parts.push(paint(at(new THREE.CylinderGeometry(0.1, 0.16, 1.4, 5), 0, 0.7, 0, 0, 0, 0.12), { colour: 0x7c5a3c, seed }));
    parts.push(paint(at(new THREE.CylinderGeometry(0.06, 0.09, 0.8, 5), 0.28, 1.55, 0, 0, 0, -0.6), { colour: 0x7c5a3c, seed }));
    parts.push(roundNormals(paint(at(blob(1.25, 2, seed, 0.14), 0.2, 1.95, 0, 0, 0, 0, 1, 0.3, 1), { colour: 0x4f8a30, top: 0x96c24a, y0: 1.75, y1: 2.15, jitter: 0.02, seed }), 0.2, 1.7, 0, 0.6));
    parts.push(roundNormals(paint(at(blob(0.8, 2, seed + 1, 0.14), -0.55, 1.72, 0.3, 0, 0, 0, 1, 0.32, 1), { colour: 0x4f8a30, top: 0x96c24a, y0: 1.55, y1: 1.9, jitter: 0.02, seed: seed + 1 }), -0.55, 1.5, 0.3, 0.6));
  } else if (kind === 'willow') {
    trunk(1.1, 0.2, 0x5d4a36);
    parts.push(roundNormals(paint(at(blob(0.95, 2, seed, 0.12), 0, 1.85, 0, 0, 0, 0, 1, 0.75, 1), { colour: 0x45703a, top: 0x8ab052, y0: 1.3, y1: 2.5, jitter: 0.02, seed }), 0, 1.7, 0));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + random() * 0.3;
      const len = 0.8 + random() * 0.5;
      parts.push(paint(at(new THREE.CylinderGeometry(0.07, 0.03, len, 4), Math.cos(a) * 0.82, 1.75 - len / 2, Math.sin(a) * 0.82), { colour: 0x4f7236, top: 0x6e8f43, y0: 1.75 - len, y1: 1.75, seed: seed + i }));
    }
  } else if (kind === 'cactus') {
    parts.push(paint(at(new THREE.CapsuleGeometry(0.2, 1.1, 3, 7), 0, 0.75, 0), { colour: 0x3f8a5a, top: 0x6fb878, y0: 0, y1: 1.5, jitter: 0.05, seed }));
    for (const side of [-1, 1]) {
      if (random() < 0.25) continue;
      const hy = 0.55 + random() * 0.45;
      parts.push(paint(at(new THREE.CapsuleGeometry(0.12, 0.3, 2, 6), side * 0.3, hy, 0, 0, 0, Math.PI / 2), { colour: 0x3f8a5a, seed }));
      parts.push(paint(at(new THREE.CapsuleGeometry(0.12, 0.42, 2, 6), side * 0.45, hy + 0.3, 0), { colour: 0x4a9562, top: 0x72bb7a, y0: hy, y1: hy + 0.6, seed }));
    }
    if (random() < 0.5) parts.push(paint(at(new THREE.IcosahedronGeometry(0.09, 0), 0, 1.5, 0), { colour: 0xff7aa8 }));
  }
  return merge(parts);
}

export function reedGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const random = rng(77);
  for (let i = 0; i < 5; i++) {
    const x = (random() - 0.5) * 0.4, z = (random() - 0.5) * 0.4, h = 0.7 + random() * 0.5;
    parts.push(paint(at(new THREE.CylinderGeometry(0.018, 0.026, h, 4), x, h / 2, z, (random() - 0.5) * 0.2, 0, (random() - 0.5) * 0.2), { colour: 0x6d8f48, top: 0xa7b866, y0: 0, y1: h }));
    if (i % 2 === 0) parts.push(paint(at(new THREE.CapsuleGeometry(0.04, 0.16, 2, 5), x, h + 0.05, z), { colour: 0x7a5233 }));
  }
  return merge(parts);
}

export function mushroomGeometry(): THREE.BufferGeometry {
  return merge([
    paint(at(new THREE.CylinderGeometry(0.04, 0.05, 0.16, 5), 0, 0.08, 0), { colour: 0xf3ead2 }),
    paint(at(new THREE.SphereGeometry(0.11, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.15, 0), { colour: 0xe0503f, jitter: 0.04 }),
    paint(at(new THREE.CylinderGeometry(0.03, 0.04, 0.11, 5), 0.13, 0.055, 0.07), { colour: 0xf3ead2 }),
    paint(at(new THREE.SphereGeometry(0.075, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0.13, 0.1, 0.07), { colour: 0xe0503f }),
  ]);
}

// ───────── World features ─────────

export function boulderGeometry(seed: number): THREE.BufferGeometry {
  const random = rng(seed * 13 + 5);
  const parts = [paint(at(blob(0.72, 2, seed, 0.24), 0, 0.42, 0, 0, random() * 6, 0, 1.15, 0.85, 1), { colour: 0x8a8d86, top: 0xcfd0c4, y0: 0, y1: 1.1, jitter: 0.03, seed })];
  parts.push(paint(at(blob(0.42, 2, seed + 3, 0.24), 0.55, 0.2, 0.3, 0, 0, 0, 1, 0.7, 1), { colour: 0x878a83, top: 0xc0c1b5, y0: 0, y1: 0.5, jitter: 0.03, seed: seed + 3 }));
  // A cap of moss on some boulders.
  if (seed % 2) parts.push(paint(at(blob(0.5, 2, seed + 7, 0.2), -0.05, 0.92, 0.05, 0, 0, 0, 1.2, 0.28, 1.1), { colour: 0x5f9a40, top: 0x86c256, y0: 0.8, y1: 1.05, jitter: 0.03, seed: seed + 7 }));
  return merge(parts);
}

export function logGeometry(): THREE.BufferGeometry {
  const log = new THREE.CylinderGeometry(0.28, 0.32, 2.3, 10, 1);
  log.rotateZ(Math.PI / 2);
  const parts = [
    paint(at(log, 0, 0.28, 0), { colour: 0x6e4a2e, top: 0x8a6240, y0: 0, y1: 0.6, jitter: 0.1 }),
    paint(at(new THREE.CylinderGeometry(0.25, 0.25, 0.02, 10).rotateZ(Math.PI / 2), 1.16, 0.28, 0), { colour: 0xd9b27a }),
    paint(at(new THREE.CylinderGeometry(0.29, 0.29, 0.02, 10).rotateZ(Math.PI / 2), -1.16, 0.28, 0), { colour: 0xd9b27a }),
    paint(at(new THREE.CylinderGeometry(0.05, 0.08, 0.6, 5), 0.4, 0.62, 0.05, 0.3, 0, -0.5), { colour: 0x6e4a2e }),
    paint(at(blob(0.18, 0, 4, 0.3), -0.5, 0.55, 0.1, 0, 0, 0, 1.2, 0.5, 1), { colour: 0x6f9a48, jitter: 0.12 }),
    paint(at(new THREE.SphereGeometry(0.07, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0.2, 0.55, 0.2), { colour: 0xe0503f }),
  ];
  return merge(parts);
}

export function stumpGeometry(): THREE.BufferGeometry {
  return merge([
    paint(at(new THREE.CylinderGeometry(0.32, 0.4, 0.45, 9), 0, 0.22, 0), { colour: 0x6e4a2e, top: 0x7e5737, y0: 0, y1: 0.45, jitter: 0.1 }),
    paint(at(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 9), 0, 0.455, 0), { colour: 0xd9b27a, jitter: 0 }),
    paint(at(new THREE.TorusGeometry(0.17, 0.015, 3, 12).rotateX(Math.PI / 2), 0, 0.47, 0), { colour: 0xa47e52, jitter: 0 }),
    paint(at(new THREE.CylinderGeometry(0.05, 0.09, 0.3, 5), 0.38, 0.1, 0.1, 0, 0, 1.1), { colour: 0x6e4a2e }),
  ]);
}

export function berryBushGeometry(withBerries = true): THREE.BufferGeometry {
  const parts = [
    roundNormals(paint(at(blob(0.48, 2, 31, 0.12), 0, 0.38, 0, 0, 0, 0, 1.1, 0.8, 1), { colour: 0x2f7d30, top: 0x6ab84f, y0: 0.1, y1: 0.8, jitter: 0.02, seed: 31 }), 0.1, 0.2, 0.05, 0.6),
    roundNormals(paint(at(blob(0.32, 2, 32, 0.12), 0.38, 0.3, 0.15), { colour: 0x2f7d30, top: 0x6ab84f, y0: 0.05, y1: 0.6, jitter: 0.02, seed: 32 }), 0.1, 0.2, 0.05, 0.6),
  ];
  const random = rng(33);
  for (let i = 0; i < (withBerries ? 12 : 0); i++) {
    const a = random() * Math.PI * 2, r = 0.35 + random() * 0.2;
    parts.push(paint(at(new THREE.SphereGeometry(0.065, 8, 6), Math.cos(a) * r, 0.25 + random() * 0.45, Math.sin(a) * r), { colour: i % 3 ? 0x3e5fd8 : 0xe0303f, jitter: 0 }));
  }
  return merge(parts);
}

export function haybaleGeometry(): THREE.BufferGeometry {
  const bale = new THREE.CylinderGeometry(0.52, 0.52, 0.95, 14);
  bale.rotateZ(Math.PI / 2);
  return merge([
    paint(at(bale, 0, 0.52, 0), { colour: 0xd9b24f, top: 0xf0cf6a, y0: 0, y1: 1, jitter: 0.12 }),
    paint(at(new THREE.TorusGeometry(0.53, 0.025, 3, 18).rotateY(Math.PI / 2), 0.25, 0.52, 0), { colour: 0x9a6a3a, jitter: 0 }),
    paint(at(new THREE.TorusGeometry(0.53, 0.025, 3, 18).rotateY(Math.PI / 2), -0.25, 0.52, 0), { colour: 0x9a6a3a, jitter: 0 }),
  ]);
}

export function menhirGeometry(seed: number): THREE.BufferGeometry {
  return merge([
    paint(at(blob(0.45, 1, seed, 0.25), 0, 1.0, 0, 0.05, 0, 0.06, 0.75, 2.3, 0.55), { colour: 0x8c8f8a, top: 0xb5b8ae, y0: 0, y1: 2, jitter: 0.1, seed }),
    paint(at(blob(0.3, 1, seed + 1, 0.3), 0.05, 1.95, 0.1, 0, 0, 0, 1, 0.35, 0.8), { colour: 0x6f9a48, jitter: 0.12, seed: seed + 1 }),
    paint(at(blob(0.25, 0, seed + 2, 0.3), 0.45, 0.12, 0.2, 0, 0, 0, 1, 0.6, 1), { colour: 0x8a8d86, jitter: 0.1, seed: seed + 2 }),
  ]);
}

export function benchGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) parts.push(paint(at(new THREE.BoxGeometry(1.5, 0.06, 0.13), 0, 0.46, -0.16 + i * 0.15), { colour: i % 2 ? 0xb07a4a : 0xa06a3e, jitter: 0.05 }));
  for (let i = 0; i < 2; i++) parts.push(paint(at(new THREE.BoxGeometry(1.5, 0.12, 0.05), 0, 0.72 + i * 0.17, -0.27, -0.2), { colour: 0xa06a3e, jitter: 0.05 }));
  for (const x of [-0.62, 0.62]) {
    parts.push(paint(at(new THREE.BoxGeometry(0.07, 0.46, 0.07), x, 0.23, 0.12), { colour: 0x3b4350 }));
    parts.push(paint(at(new THREE.BoxGeometry(0.07, 0.95, 0.07), x, 0.47, -0.25, -0.2), { colour: 0x3b4350 }));
    parts.push(paint(at(new THREE.BoxGeometry(0.07, 0.06, 0.45), x, 0.6, -0.05), { colour: 0x3b4350 }));
  }
  return merge(parts);
}

export function wellGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const ring = new THREE.CylinderGeometry(0.72, 0.78, 0.7, 12, 1, true);
  parts.push(paint(at(ring, 0, 0.35, 0), { colour: 0x9a9a92, top: 0xb9b8ad, y0: 0, y1: 0.7, jitter: 0.14 }));
  parts.push(paint(at(new THREE.TorusGeometry(0.72, 0.09, 5, 14).rotateX(Math.PI / 2), 0, 0.7, 0), { colour: 0xc2c0b4, jitter: 0.08 }));
  parts.push(paint(at(new THREE.CylinderGeometry(0.66, 0.66, 0.04, 12), 0, 0.42, 0), { colour: 0x2f6f8f, jitter: 0 }));
  for (const x of [-0.65, 0.65]) parts.push(paint(at(new THREE.BoxGeometry(0.1, 1.5, 0.1), x, 1.2, 0), { colour: 0x7a5236 }));
  parts.push(paint(at(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 6).rotateZ(Math.PI / 2), 0, 1.45, 0), { colour: 0x6a4a30 }));
  for (const side of [-1, 1]) parts.push(paint(at(new THREE.BoxGeometry(1.7, 0.07, 0.75), 0, 2.07, side * 0.3, side * 0.62), { colour: 0xc4553f, jitter: 0.06 }));
  parts.push(paint(at(new THREE.CylinderGeometry(0.13, 0.11, 0.2, 8), 0.12, 1.15, 0), { colour: 0x8a5a3a }));
  return merge(parts);
}

export function signpostGeometry(): THREE.BufferGeometry {
  return merge([
    paint(at(new THREE.BoxGeometry(0.12, 1.5, 0.12), 0, 0.75, 0), { colour: 0x6d5039 }),
    paint(at(new THREE.BoxGeometry(1.35, 0.42, 0.07), 0.1, 1.28, 0), { colour: 0x9c7450, jitter: 0.04 }),
    paint(at(new THREE.ConeGeometry(0.23, 0.3, 3).rotateZ(-Math.PI / 2), 0.92, 1.28, 0, 0, 0, 0, 1, 1, 0.3), { colour: 0x9c7450 }),
  ]);
}

/** Rocky ledge behind a pond waterfall. */
export function cliffGeometry(seed: number): THREE.BufferGeometry {
  const random = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.55 + (random() - 0.5) * 0.2, h = 1.7 + random() * 0.9 - Math.abs(i - 3) * 0.25;
    parts.push(paint(at(blob(0.65, 1, seed + i, 0.35), x, h * 0.45, -0.45 - random() * 0.3, 0, random() * 6, 0, 0.9, h * 0.8, 0.9), { colour: 0x7f8079, top: 0xa9aa9f, y0: -0.6, y1: h, jitter: 0.12, seed: seed + i }));
  }
  parts.push(paint(at(blob(0.9, 1, seed + 20, 0.3), 0, 2.45, -0.75, 0, 0, 0, 2.2, 0.35, 1), { colour: 0x5f8f3f, top: 0x86b856, y0: 2.3, y1: 2.7, jitter: 0.1, seed: seed + 20 }));
  parts.push(paint(at(new THREE.BoxGeometry(0.75, 0.12, 1.0), 0, 2.38, -0.55), { colour: 0x6fc4d8, jitter: 0 }));
  return merge(parts);
}

/** A street tree in a square stone planter (city pavements). */
export function planterGeometry(): THREE.BufferGeometry {
  return merge([
    paint(at(new THREE.BoxGeometry(0.95, 0.45, 0.95), 0, 0.22, 0), { colour: 0x9a9890, top: 0xc2bfb6, y0: 0, y1: 0.45, jitter: 0.04 }),
    paint(at(new THREE.BoxGeometry(0.8, 0.05, 0.8), 0, 0.45, 0), { colour: 0x5a4030 }),
    paint(at(new THREE.CylinderGeometry(0.07, 0.1, 1.3, 6), 0, 1.05, 0), { colour: 0x6e4a2e }),
    roundNormals(paint(at(blob(0.6, 2, 61, 0.12), 0, 1.9, 0, 0, 0, 0, 1, 0.9, 1), { colour: 0x2f7d30, top: 0x7cc455, y0: 1.4, y1: 2.4, jitter: 0.02, seed: 61 }), 0, 1.75, 0),
  ]);
}

/** Churchyard headstones: a rounded slab, a cross, or a squat old stone. */
export function graveGeometry(variant: number): THREE.BufferGeometry {
  const stone = { colour: 0x9a9a94, top: 0xbdbcb3, y0: 0, y1: 0.9, jitter: 0.08 };
  const parts: THREE.BufferGeometry[] = [paint(at(blob(0.42, 1, 70 + variant, 0.2), 0, 0.02, 0, 0, 0, 0, 1, 0.12, 0.8), { colour: 0x5f8a3f, top: 0x7aa84e, y0: 0, y1: 0.1, jitter: 0.05 })];
  if (variant === 0) {
    parts.push(paint(at(new THREE.BoxGeometry(0.5, 0.55, 0.12), 0, 0.3, -0.15), stone));
    parts.push(paint(at(new THREE.CylinderGeometry(0.25, 0.25, 0.12, 12, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), 0, 0.57, -0.15), stone));
  } else if (variant === 1) {
    parts.push(paint(at(new THREE.BoxGeometry(0.12, 0.85, 0.12), 0, 0.42, -0.15), stone));
    parts.push(paint(at(new THREE.BoxGeometry(0.46, 0.12, 0.12), 0, 0.6, -0.15), stone));
  } else {
    parts.push(paint(at(new THREE.BoxGeometry(0.55, 0.42, 0.16), 0, 0.2, -0.15, 0.08, 0, 0.06), { ...stone, colour: 0x8a8c84 }));
  }
  return merge(parts);
}

/** A white-washed tower windmill with a thatched cap; the sails are separate so they can turn. */
export function windmillGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(paint(at(new THREE.CylinderGeometry(1.45, 1.6, 0.4, 10), 0, 0.2, 0), { colour: 0x8f8a80, top: 0xa9a49a, y0: 0, y1: 0.4, jitter: 0.08 }));
  parts.push(paint(at(new THREE.CylinderGeometry(0.95, 1.3, 4.4, 10), 0, 2.6, 0), { colour: 0xece6d8, top: 0xf6f1e6, y0: 0.4, y1: 4.8, jitter: 0.05 }));
  parts.push(paint(at(new THREE.TorusGeometry(1.0, 0.08, 5, 14).rotateX(Math.PI / 2), 0, 4.75, 0), { colour: 0x7a5236 }));
  parts.push(paint(at(new THREE.ConeGeometry(1.25, 1.6, 10), 0, 5.6, 0), { colour: 0xb88a4a, top: 0xd8ae66, y0: 4.8, y1: 6.4, jitter: 0.1 }));
  // Door, windows and a little balcony facing the sails.
  parts.push(paint(at(new THREE.BoxGeometry(0.7, 1.15, 0.12), 0, 0.98, 1.22, -0.26), { colour: 0x6a4a30 }));
  for (const y of [2.4, 3.6]) parts.push(paint(at(new THREE.BoxGeometry(0.42, 0.5, 0.1), 0, y, 1.13 - (y - 2.4) * 0.07, -0.1), { colour: 0x4f6f8a }));
  parts.push(paint(at(new THREE.BoxGeometry(0.3, 0.3, 0.9), 0, 4.6, 1.15), { colour: 0x6a4a30 }));
  return merge(parts);
}

export function windmillSailsGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [paint(at(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 10).rotateX(Math.PI / 2), 0, 0, 0), { colour: 0x5a3a26 })];
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    const blade = [
      paint(at(new THREE.BoxGeometry(0.12, 2.9, 0.1), 0, 1.6, 0), { colour: 0x6a4a30 }),
      paint(at(new THREE.BoxGeometry(0.62, 2.3, 0.04), 0.38, 1.85, 0.02), { colour: 0xf2ece0, jitter: 0.04 }),
    ];
    for (let k = 0; k < 6; k++) blade.push(paint(at(new THREE.BoxGeometry(0.7, 0.05, 0.06), 0.36, 0.8 + k * 0.42, 0.05), { colour: 0x7a5236 }));
    for (const g of blade) parts.push(g.rotateZ(a));
  }
  return merge(parts);
}
