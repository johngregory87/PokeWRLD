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
    paint(at(blob(0.62, 1, seed, 0.38), 0, 0.22, 0, 0, seed, 0, 1, 0.72, 1), { colour: 0x8c8f88, top: 0xc3c4b8, y0: -0.1, y1: 0.7, jitter: 0.1, seed }),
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
    const dark = kind === 'jungle' ? 0x2f7a3c : 0x3f8a3a, light = kind === 'jungle' ? 0x6fbf55 : 0x93d25a;
    const blobs = 3 + Math.floor(random() * 2);
    for (let i = 0; i < blobs; i++) {
      const angle = (i / blobs) * Math.PI * 2 + random();
      const radius = (0.62 + random() * 0.28) * big;
      const off = i === 0 ? 0 : 0.42 * big;
      parts.push(paint(at(blob(radius, 1, seed + i, 0.22), Math.cos(angle) * off, (1.55 + random() * 0.45 + (i === 0 ? 0.25 : 0)) * big, Math.sin(angle) * off), { colour: dark, top: light, y0: 1.0 * big, y1: 2.55 * big, jitter: 0.08, seed: seed + i }));
    }
  } else if (kind === 'pine' || kind === 'snowpine') {
    trunk(0.9, 0.15, 0x6a4a33);
    const tiers = [[0.95, 1.05, 0.95], [0.74, 0.95, 1.55], [0.52, 0.85, 2.08], [0.3, 0.6, 2.5]];
    tiers.forEach(([r, h, y], i) => {
      const cone = at(new THREE.ConeGeometry(r, h, 7, 1), 0, y, 0, 0, random() * 2);
      parts.push(paint(cone, kind === 'snowpine'
        ? { colour: 0x2f6a4c, top: 0xf2f8fa, y0: y - h * 0.1, y1: y + h * 0.5, jitter: 0.06, seed: seed + i }
        : { colour: 0x2b6a45, top: 0x55a05f, y0: y - h / 2, y1: y + h / 2, jitter: 0.07, seed: seed + i }));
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
    parts.push(paint(at(blob(1.25, 1, seed, 0.2), 0.2, 1.95, 0, 0, 0, 0, 1, 0.3, 1), { colour: 0x5b8a33, top: 0x9bbf4c, y0: 1.75, y1: 2.15, jitter: 0.08, seed }));
    parts.push(paint(at(blob(0.8, 1, seed + 1, 0.2), -0.55, 1.72, 0.3, 0, 0, 0, 1, 0.32, 1), { colour: 0x5b8a33, top: 0x9bbf4c, y0: 1.55, y1: 1.9, jitter: 0.08, seed: seed + 1 }));
  } else if (kind === 'willow') {
    trunk(1.1, 0.2, 0x5d4a36);
    parts.push(paint(at(blob(0.95, 1, seed, 0.2), 0, 1.85, 0, 0, 0, 0, 1, 0.75, 1), { colour: 0x4b6b34, top: 0x8aa250, y0: 1.3, y1: 2.5, jitter: 0.1, seed }));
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
