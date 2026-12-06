import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CharacterFactory, type CharacterRig } from './characters';
import type { Building } from './world';

export type InteriorInteraction = 'shop' | 'nurse' | 'pc' | 'house' | null;

const tmp = new THREE.Color();

/** Vertex-coloured, non-indexed geometry so every piece can merge into one mesh. */
function colour(geometry: THREE.BufferGeometry, hex: number, jitter = 0.025, seed = 1): THREE.BufferGeometry {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  if (geo !== geometry) geometry.dispose();
  if (geo.getAttribute('uv')) geo.deleteAttribute('uv');
  const count = geo.getAttribute('position').count;
  const colours = new Float32Array(count * 3);
  let s = seed * 9301 + 49297;
  for (let face = 0; face < count; face += 3) {
    s = (s * 9301 + 49297) % 233280;
    tmp.setHex(hex).multiplyScalar(1 + (s / 233280 - 0.5) * jitter * 2);
    for (let k = 0; k < 3 && face + k < count; k++) {
      colours[(face + k) * 3] = tmp.r;
      colours[(face + k) * 3 + 1] = tmp.g;
      colours[(face + k) * 3 + 2] = tmp.b;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geo;
}

/** A compact, deterministic room. Only the active building has a 3D interior. */
export class InteriorScene {
  readonly group = new THREE.Group();
  readonly resident: CharacterRig;
  private readonly solid: THREE.BufferGeometry[] = [];
  private readonly glowing: THREE.BufferGeometry[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor(readonly building: Building, characters: CharacterFactory) {
    const kind = building.kind;
    const seed = Math.abs(building.x * 17 + building.z * 31) | 0;
    const wall = kind === 'centre' ? 0xfff4ec : kind === 'shop' ? 0xeef4f6 : [0xf1e2c6, 0xe7eadb, 0xf2dccf][seed % 3];
    const wainscot = kind === 'centre' ? 0xf28b86 : kind === 'shop' ? 0x8fb7da : [0x9b7a5a, 0x6f8f7a, 0xa0705f][seed % 3];
    const trim = kind === 'centre' ? 0xe2463f : kind === 'shop' ? 0x2f6fcf : 0x6b4b34;

    // Floor.
    for (let ix = 0; ix < 10; ix++) for (let iz = 0; iz < 8; iz++) {
      const x = -4.5 + ix, z = -3.5 + iz;
      let c: number;
      if (kind === 'centre') c = (ix + iz) % 2 ? 0xfdf8f2 : 0xf6d9d4;
      else if (kind === 'shop') c = (ix + iz) % 2 ? 0xe9eef0 : 0xd6e0e6;
      else c = [0xc28d5e, 0xb98257, 0xcb9868][(ix * 3 + iz * 7 + seed) % 3];
      this.box(0.995, 0.2, 0.995, x, -0.1, z, c);
    }
    if (kind === 'house') for (let iz = -3; iz <= 4; iz++) this.box(10, 0.012, 0.02, 0, 0.006, iz - 0.5, 0x9a6a44);

    // Walls with wainscot, chair rail and baseboard.
    const wallH = 2.7;
    this.box(10.4, wallH, 0.3, 0, wallH / 2, -4.1, wall);
    this.box(0.3, wallH, 8.2, -5.1, wallH / 2, 0, wall);
    this.box(0.3, wallH, 8.2, 5.1, wallH / 2, 0, wall);
    this.box(10, 1.0, 0.06, 0, 0.5, -3.93, wainscot);
    this.box(0.06, 1.0, 7.9, -4.93, 0.5, 0, wainscot);
    this.box(0.06, 1.0, 7.9, 4.93, 0.5, 0, wainscot);
    this.box(10, 0.08, 0.1, 0, 1.02, -3.9, trim);
    this.box(0.1, 0.08, 7.9, -4.9, 1.02, 0, trim);
    this.box(0.1, 0.08, 7.9, 4.9, 1.02, 0, trim);
    // Low front wall so the room stays visible from the camera.
    this.box(4.2, 0.5, 0.22, -2.9, 0.25, 3.95, wall);
    this.box(4.2, 0.5, 0.22, 2.9, 0.25, 3.95, wall);
    this.box(4.2, 0.06, 0.26, -2.9, 0.52, 3.95, trim);
    this.box(4.2, 0.06, 0.26, 2.9, 0.52, 3.95, trim);
    // Doormat.
    this.box(1.5, 0.03, 0.75, 0, 0.015, 3.55, kind === 'house' ? 0x8b5a3c : trim);
    this.box(1.2, 0.035, 0.5, 0, 0.02, 3.55, kind === 'house' ? 0xb07a52 : 0xffffff);
    // Back windows.
    for (const x of [-3.55, 3.55]) {
      if (kind === 'centre' && x > 0) continue;
      this.box(1.3, 0.95, 0.08, x, 1.75, -3.92, 0xffffff);
      this.glow(1.12, 0.78, 0.09, x, 1.75, -3.9, 0xbfe6ff);
      this.box(0.05, 0.78, 0.1, x, 1.75, -3.88, 0xffffff);
      this.box(1.12, 0.05, 0.1, x, 1.75, -3.88, 0xffffff);
      this.box(1.45, 0.08, 0.2, x, 1.25, -3.86, 0xffffff);
    }
    // Ceiling lamps hint as glowing discs on the back wall top.
    this.box(10.2, 0.14, 0.32, 0, wallH, -4.0, trim);

    if (kind === 'centre') this.centre();
    else if (kind === 'shop') this.shop(seed);
    else this.house(seed);

    const merged = mergeGeometries(this.solid)!;
    this.solid.forEach((g) => g.dispose());
    merged.computeVertexNormals();
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mesh = new THREE.Mesh(merged, material);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    this.group.add(mesh);
    this.geometries.push(merged);
    this.materials.push(material);
    if (this.glowing.length) {
      const glow = mergeGeometries(this.glowing)!;
      this.glowing.forEach((g) => g.dispose());
      const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
      this.group.add(new THREE.Mesh(glow, glowMaterial));
      this.geometries.push(glow);
      this.materials.push(glowMaterial);
    }

    const outfit = kind === 'centre' ? 1 : kind === 'shop' ? 4 : [2, 3, 5, 6][seed % 4];
    this.resident = characters.create(outfit, false);
    this.resident.root.scale.setScalar(1.2);
    this.resident.root.position.set(kind === 'house' ? 1.5 : kind === 'centre' ? 0 : 1.65, 0, kind === 'house' ? -1.5 : -2.75);
    this.resident.root.rotation.y = 0;
    this.group.add(this.resident.root);
  }

  private box(w: number, h: number, d: number, x: number, y: number, z: number, c: number, ry = 0): void {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    this.solid.push(colour(g, c, 0.025, Math.floor(x * 13 + z * 7 + y * 3)));
  }

  private cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, c: number, segments = 12): void {
    const g = new THREE.CylinderGeometry(rt, rb, h, segments);
    g.translate(x, y, z);
    this.solid.push(colour(g, c));
  }

  private ball(r: number, x: number, y: number, z: number, c: number, sy = 1): void {
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.scale(1, sy, 1);
    g.translate(x, y, z);
    this.solid.push(colour(g, c, 0.08, Math.floor(x * 10 + z * 10)));
  }

  private glow(w: number, h: number, d: number, x: number, y: number, z: number, c: number): void {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    this.glowing.push(colour(g, c, 0));
  }

  private plant(x: number, z: number, scale = 1): void {
    this.cyl(0.24 * scale, 0.18 * scale, 0.4 * scale, x, 0.2 * scale, z, 0xc8734a);
    this.cyl(0.25 * scale, 0.25 * scale, 0.05 * scale, x, 0.41 * scale, z, 0xa95f3c);
    this.ball(0.36 * scale, x, 0.78 * scale, z, 0x4f9a43, 1.1);
    this.ball(0.24 * scale, x + 0.18 * scale, 1.02 * scale, z - 0.08 * scale, 0x6fb85a);
    this.ball(0.2 * scale, x - 0.16 * scale, 0.98 * scale, z + 0.1 * scale, 0x5aa84c);
  }

  private rug(w: number, d: number, x: number, z: number, outer: number, inner: number): void {
    this.box(w, 0.025, d, x, 0.013, z, outer);
    this.box(w - 0.3, 0.03, d - 0.3, x, 0.016, z, inner);
    this.box(w - 0.6, 0.034, d - 0.6, x, 0.018, z, outer);
    this.box(w - 0.75, 0.038, d - 0.75, x, 0.02, z, inner);
  }

  private centre(): void {
    // Reception counter: blocked region |x| < 2.85, -2.25 < z < -0.92.
    this.box(5.4, 1.0, 0.9, 0, 0.5, -1.6, 0xfbeeea);
    this.box(5.4, 0.3, 0.92, 0, 0.15, -1.6, 0xe2463f);
    this.box(5.6, 0.1, 1.05, 0, 1.05, -1.6, 0xe2463f);
    this.box(5.4, 0.06, 0.06, 0, 0.72, -1.14, 0xffffff);
    for (const side of [-1, 1]) this.cyl(0.46, 0.46, 1.0, side * 2.7, 0.5, -1.6, 0xfbeeea, 16);
    for (const side of [-1, 1]) this.cyl(0.53, 0.53, 0.1, side * 2.7, 1.05, -1.6, 0xe2463f, 16);
    // Healing machine behind the nurse.
    this.box(2.4, 1.25, 0.55, 0, 0.62, -3.55, 0xeceff3);
    this.box(2.2, 0.2, 0.6, 0, 1.32, -3.55, 0xe2463f);
    for (let i = 0; i < 6; i++) {
      const x = -0.75 + (i % 3) * 0.75, y = 1.0 - Math.floor(i / 3) * 0.42;
      this.cyl(0.14, 0.14, 0.06, x, y, -3.26, 0xc8ced6, 14);
      this.glow(0.18, 0.18, 0.04, x, y, -3.22, i % 2 ? 0xff7a72 : 0xffffff);
    }
    this.box(2.6, 0.45, 0.1, 0, 2.25, -3.92, 0xe2463f);
    this.glow(0.7, 0.3, 0.05, 0, 2.25, -3.86, 0xffffff);
    // PC on the right: blocked region 2.85 < x < 4.25, -3.25 < z < -2.05.
    this.box(1.3, 0.8, 1.0, 3.55, 0.4, -2.65, 0x7f9aa6);
    this.box(1.35, 0.07, 1.05, 3.55, 0.82, -2.65, 0x5d7682);
    this.box(0.95, 0.68, 0.12, 3.55, 1.25, -2.95, 0x39444e);
    this.glow(0.82, 0.55, 0.05, 3.55, 1.25, -2.87, 0x8ff0e4);
    this.box(0.6, 0.04, 0.22, 3.55, 0.88, -2.45, 0xdfe6ea);
    this.box(0.12, 0.3, 0.12, 3.55, 0.95, -3.0, 0x39444e);
    // Waiting area.
    for (const side of [-1, 1]) {
      this.box(0.55, 0.42, 2.0, side * 4.45, 0.21, 1.2, 0xe2463f);
      this.box(0.18, 0.55, 2.0, side * 4.72, 0.62, 1.2, 0xe2463f);
      this.box(0.6, 0.06, 2.05, side * 4.45, 0.44, 1.2, 0xff8c86);
      this.plant(side * 4.35, 2.95, 0.9);
    }
    this.plant(-3.9, -3.3, 1.1);
    this.rug(3.2, 2.0, 0, 1.6, 0xe2463f, 0xfbeeea);
    // Poster on the left wall.
    this.box(0.06, 0.9, 1.3, -4.86, 1.75, -1.2, 0xffffff);
    this.box(0.07, 0.6, 1.0, -4.85, 1.75, -1.2, 0xf6c34a);
  }

  private shop(seed: number): void {
    // Counter: blocked region -0.45 < x < 3.65, -2.3 < z < -0.92.
    this.box(3.6, 1.0, 0.95, 1.6, 0.5, -1.6, 0x9a7352);
    this.box(3.75, 0.1, 1.08, 1.6, 1.05, -1.6, 0x2f6fcf);
    this.box(3.6, 0.08, 0.06, 1.6, 0.6, -1.11, 0xf2d14a);
    this.box(0.55, 0.32, 0.42, 2.7, 1.26, -1.7, 0x4a4f58);
    this.glow(0.32, 0.12, 0.04, 2.7, 1.34, -1.48, 0x9ff0a8);
    this.box(0.5, 0.05, 0.3, 0.6, 1.12, -1.55, 0xffffff);
    // Wall shelving packed with goods.
    const goods = [0xe2463f, 0x2f6fcf, 0xf2d14a, 0x5aa84c, 0xff8c86, 0x9b6bb5, 0xffffff];
    for (const x of [-3.8, -2.2]) {
      this.box(1.45, 2.1, 0.55, x, 1.05, -3.6, 0xb08a64);
      for (let shelf = 0; shelf < 4; shelf++) {
        const y = 0.3 + shelf * 0.5;
        this.box(1.4, 0.05, 0.55, x, y, -3.45, 0x8a6a4a);
        for (let i = 0; i < 5; i++) {
          const c = goods[(i + shelf * 2 + seed + (x < -3 ? 0 : 3)) % goods.length];
          if ((i + shelf) % 3 === 0) this.cyl(0.1, 0.1, 0.28, x - 0.52 + i * 0.26, y + 0.17, -3.42, c, 10);
          else this.box(0.2, 0.3, 0.22, x - 0.52 + i * 0.26, y + 0.18, -3.42, c);
        }
      }
    }
    // Ball display bin near the entrance (walk-through decoration kept low).
    this.box(1.2, 0.5, 0.8, -3.6, 0.25, 1.0, 0x8a6a4a);
    for (let i = 0; i < 6; i++) {
      const x = -3.95 + (i % 3) * 0.35, z = 0.85 + Math.floor(i / 3) * 0.3;
      this.ball(0.13, x, 0.6, z, 0xe2463f, 1);
      this.box(0.27, 0.025, 0.05, x, 0.6, z + 0.12, 0x26222c);
    }
    this.box(0.08, 0.7, 0.08, -3.6, 0.85, 1.6, 0x4a4f58);
    this.box(0.7, 0.4, 0.05, -3.6, 1.35, 1.6, 0xf2d14a);
    // Cooler on the right wall.
    this.box(0.7, 1.9, 1.3, 4.55, 0.95, 1.0, 0xdfe8f5);
    this.glow(0.05, 1.5, 1.05, 4.18, 1.05, 1.0, 0xcfefff);
    for (let shelf = 0; shelf < 3; shelf++) for (let i = 0; i < 3; i++) this.cyl(0.08, 0.08, 0.25, 4.45, 0.5 + shelf * 0.5, 0.65 + i * 0.35, goods[(i + shelf) % goods.length], 8);
    this.plant(4.3, 3.0, 0.9);
    this.rug(2.4, 1.6, -1.4, 1.9, 0x2f6fcf, 0xdfe8f5);
    this.box(2.4, 0.5, 0.06, 1.6, 2.2, -3.9, 0x2f6fcf);
    this.glow(1.8, 0.28, 0.04, 1.6, 2.2, -3.86, 0xffffff);
  }

  private house(seed: number): void {
    // Sofa: blocked region x < -1.3, -2.35 < z < -0.35.
    const sofa = [0x6f8fc0, 0xc06f6f, 0x7aa06a, 0xc9a25a][seed % 4];
    this.box(2.9, 0.42, 1.3, -2.95, 0.3, -1.35, sofa);
    this.box(2.9, 0.75, 0.35, -2.95, 0.62, -1.88, sofa);
    for (const side of [-1, 1]) this.box(0.32, 0.6, 1.3, -2.95 + side * 1.3, 0.45, -1.35, sofa);
    for (const x of [-3.6, -2.3]) this.box(0.6, 0.12, 0.5, x, 0.56, -1.25, tmp.setHex(sofa).multiplyScalar(1.15).getHex());
    this.box(1.3, 0.38, 0.75, -2.95, 0.2, 0.25, 0x8a5a3a);
    this.box(1.38, 0.06, 0.82, -2.95, 0.41, 0.25, 0xa06a44);
    this.cyl(0.12, 0.1, 0.18, -2.7, 0.53, 0.2, 0xf2f0e8, 10);
    this.rug(3.4, 2.4, -2.8, -0.6, [0xb45a4a, 0x4a6aa0, 0x6a8a4a][seed % 3], 0xf2e2c2);
    // Bed and bedside table at the back right.
    this.box(2.2, 0.45, 1.7, 2.8, 0.23, -2.95, 0x8a6244);
    this.box(2.1, 0.18, 1.6, 2.8, 0.52, -2.95, 0xf8f3e8);
    this.box(2.12, 0.2, 1.0, 2.8, 0.55, -2.55, [0x5f8fc9, 0xe08aa0, 0x7cba8a, 0xf0b85a][seed % 4]);
    this.box(0.8, 0.16, 0.45, 2.8, 0.66, -3.5, 0xffffff);
    this.box(2.2, 0.9, 0.12, 2.8, 0.65, -3.82, 0x8a6244);
    this.box(0.55, 0.55, 0.5, 4.3, 0.28, -3.4, 0xa0724c);
    this.cyl(0.08, 0.12, 0.3, 4.3, 0.7, -3.4, 0xf2d14a, 8);
    this.glow(0.22, 0.18, 0.22, 4.3, 0.92, -3.4, 0xffe6a8);
    // Bookshelves against both side walls.
    for (const x of [-4.55, 4.55]) {
      this.box(0.6, 1.9, 1.0, x, 0.95, 1.6, 0x74583d);
      for (let y = 0.35; y < 1.7; y += 0.45) for (let b = 0; b < 4; b++) {
        this.box(0.4, 0.34, 0.18, x + (x < 0 ? 0.08 : -0.08), y + 0.19, 1.25 + b * 0.22, [0x597d70, 0xb96d57, 0x6f6fa8, 0xd9b45a][(b + Math.round(y * 3) + seed) % 4]);
      }
    }
    // Dining table with chairs near the resident.
    this.cyl(0.65, 0.65, 0.07, 1.0, 0.72, 0.9, 0xb07a52, 18);
    this.cyl(0.08, 0.14, 0.7, 1.0, 0.36, 0.9, 0x8a5a3a, 8);
    for (const [cx, cz] of [[0.2, 0.9], [1.8, 0.9]]) {
      this.box(0.45, 0.06, 0.45, cx, 0.45, cz, 0xa06a44);
      this.box(0.06, 0.5, 0.45, cx + (cx < 1 ? -0.2 : 0.2), 0.72, cz, 0xa06a44);
      for (const [lx, lz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) this.box(0.05, 0.45, 0.05, cx + lx, 0.22, cz + lz, 0x8a5a3a);
    }
    this.ball(0.13, 1.0, 0.85, 0.9, 0xe2463f, 0.8);
    this.ball(0.1, 1.15, 0.83, 1.0, 0xf2d14a, 0.8);
    this.plant(-4.4, -3.4, 1.0);
    this.plant(4.4, 3.1, 0.85);
    // Framed picture on the back wall.
    this.box(1.1, 0.8, 0.06, -1.0, 1.75, -3.92, 0x6b4b34);
    this.box(0.9, 0.6, 0.07, -1.0, 1.75, -3.9, 0x8fc6e8);
    this.box(0.9, 0.22, 0.075, -1.0, 1.55, -3.89, 0x7ab85a);
  }

  canWalk(x: number, z: number): boolean {
    if (Math.abs(x) > 4.45 || z < -3.4 || z > 3.65) return false;
    if (this.building.kind === 'centre' && Math.abs(x) < 2.85 && z > -2.25 && z < -0.92) return false;
    if (this.building.kind === 'centre' && x > 2.85 && x < 4.25 && z > -3.25 && z < -2.05) return false;
    if (this.building.kind === 'shop' && x > -0.45 && x < 3.65 && z > -2.3 && z < -0.92) return false;
    if (this.building.kind === 'house' && x < -1.3 && z > -2.35 && z < -0.35) return false;
    // Furniture added in the redesign.
    if (this.building.kind === 'house') {
      if (x > 1.65 && z < -2.0) return false;
      if (Math.abs(x) > 4.2 && z > 1.0 && z < 2.2) return false;
      if (Math.hypot(x - 1.0, z - 0.9) < 0.72) return false;
    }
    if (this.building.kind === 'centre' && Math.abs(x) > 4.12 && z > 0.15 && z < 2.25) return false;
    if (this.building.kind === 'shop' && ((x < -2.9 && z > 0.55 && z < 1.45) || (x > 4.15 && z > 0.3 && z < 1.7))) return false;
    return true;
  }

  interactionAt(x: number, z: number): InteriorInteraction {
    if (this.building.kind === 'centre') {
      if (x > 2.65 && z < -1.15 && z > -3.2) return 'pc';
      if (Math.abs(x) < 2.65 && z < -0.1 && z > -1.15) return 'nurse';
    } else if (this.building.kind === 'shop') {
      if (x > -0.35 && x < 3.6 && z < -0.1 && z > -1.2) return 'shop';
    } else if (Math.hypot(x - 1.5, z + 1.5) < 1.45) return 'house';
    return null;
  }

  dispose(): void {
    this.geometries.forEach((geometry) => geometry.dispose());
    this.materials.forEach((material) => material.dispose());
  }
}
