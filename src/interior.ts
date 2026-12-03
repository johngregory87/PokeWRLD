import * as THREE from 'three';
import { CharacterFactory, type CharacterRig } from './characters';
import type { Building } from './world';

export type InteriorInteraction = 'shop' | 'nurse' | 'pc' | 'house' | null;

/** A compact, deterministic room. Only the active building has a 3D interior. */
export class InteriorScene {
  readonly group = new THREE.Group();
  readonly resident: CharacterRig;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor(readonly building: Building, characters: CharacterFactory) {
    const kind = building.kind;
    const wall = kind === 'centre' ? 0xf6e9df : kind === 'shop' ? 0xe7eef0 : 0xe9d9bd;
    const floor = kind === 'centre' ? 0xd8e2db : kind === 'shop' ? 0xd7c6a6 : 0xb98c62;
    const trim = kind === 'centre' ? 0xc4515d : kind === 'shop' ? 0x4383a3 : 0x74583d;
    this.box(0, -0.13, 0, 10, 0.25, 8, floor);
    for (let x = -4.5; x <= 4.5; x += 1) this.box(x, 0.006, 0, 0.025, 0.012, 7.9, kind === 'house' ? 0xa87951 : 0xc3beb0);
    for (let z = -3.5; z <= 3.5; z += 1) this.box(0, 0.008, z, 9.9, 0.012, 0.025, kind === 'house' ? 0xa87951 : 0xc3beb0);
    this.box(0, 1.3, -4, 10, 2.6, 0.28, wall);
    this.box(-5, 1.3, 0, 0.28, 2.6, 8, wall);
    this.box(5, 1.3, 0, 0.28, 2.6, 8, wall);
    this.box(0, 0.11, -3.84, 9.7, 0.22, 0.12, trim);
    this.box(-4.95, 0.11, 0, 0.12, 0.22, 7.8, trim);
    this.box(4.95, 0.11, 0, 0.12, 0.22, 7.8, trim);
    // The near wall stays low so the room is visible from the game camera.
    this.box(-2.9, 0.23, 3.94, 4.2, 0.46, 0.18, wall);
    this.box(2.9, 0.23, 3.94, 4.2, 0.46, 0.18, wall);
    this.box(0, 0.015, 3.58, 1.35, 0.025, 0.65, trim);
    this.box(0, 2.38, -3.83, 2.1, 0.18, 0.08, trim);
    this.box(-3.55, 1.58, -3.82, 1.18, 0.68, 0.06, 0x93c7d2);
    this.box(3.55, 1.58, -3.82, 1.18, 0.68, 0.06, 0x93c7d2);

    if (kind === 'centre') {
      this.box(0, 0.55, -1.65, 5.1, 1.1, 0.75, 0xd8b7a4);
      this.box(0, 1.13, -1.65, 5.25, 0.12, 0.93, trim);
      this.box(-3.75, 0.35, -1.6, 1.1, 0.7, 1.1, 0x8ec5ae);
      this.box(-3.75, 0.79, -1.6, 0.86, 0.16, 0.87, 0xe7f1e8);
      this.box(3.55, 0.45, -2.65, 1.15, 0.9, 0.8, 0x829e9d);
      this.box(3.55, 1.02, -2.65, 0.8, 0.52, 0.08, 0x77d4d4);
      this.box(-3.4, 0.3, 1.8, 1.8, 0.6, 0.7, 0xa77f72);
      this.box(3.4, 0.3, 1.8, 1.8, 0.6, 0.7, 0xa77f72);
    } else if (kind === 'shop') {
      this.box(1.6, 0.55, -1.65, 3.4, 1.1, 0.85, 0x8c7256);
      this.box(1.6, 1.14, -1.65, 3.55, 0.12, 1, trim);
      for (const x of [-3.7, -2.35]) {
        this.box(x, 0.7, -2.65, 0.85, 1.4, 1.1, 0x987a5b);
        for (const z of [-2.95, -2.45]) this.box(x, 1.46, z, 0.52, 0.3, 0.3, z < -2.7 ? 0xe85e67 : 0x65a8cb);
      }
      this.box(-3.5, 0.55, 1.15, 1.6, 1.1, 0.75, 0xb1916b);
      this.box(-3.5, 1.18, 1.15, 1.2, 0.22, 0.5, 0xf4d77c);
    } else {
      this.box(-2.95, 0.38, -1.35, 2.6, 0.75, 1.25, 0x926c5c);
      this.box(-2.95, 0.81, -1.72, 2.6, 0.72, 0.38, 0x9e7a68);
      this.box(2.8, 0.36, -2.52, 2.4, 0.72, 1.75, 0x82674e);
      this.box(2.8, 0.78, -2.52, 2.2, 0.13, 1.62, 0xd7c7a1);
      this.box(2.35, 0.87, -3.1, 0.7, 0.12, 0.38, 0xf2e5cc);
      this.box(0, 0.42, 0.45, 1.3, 0.17, 0.95, 0xa77750);
      for (const x of [-4.35, 4.35]) {
        this.box(x, 0.9, -2.4, 0.65, 1.8, 0.85, 0x74583d);
        for (let y = 0.45; y < 1.6; y += 0.43) this.box(x, y, -1.94, 0.52, 0.26, 0.08, y < 1 ? 0x597d70 : 0xb96d57);
      }
    }
    const outfit = kind === 'centre' ? 1 : kind === 'shop' ? 4 : Math.abs((building.x * 17 + building.z * 31) | 0) % 6 + 1;
    this.resident = characters.create(outfit, false);
    this.resident.root.position.set(kind === 'house' ? 1.5 : kind === 'centre' ? 0 : 1.65, 0, kind === 'house' ? -1.5 : -2.75);
    this.resident.root.rotation.y = 0;
    this.group.add(this.resident.root);
  }

  private box(x: number, y: number, z: number, w: number, h: number, d: number, color: number): void {
    const geometry = new THREE.BoxGeometry(w, h, d);
    const material = new THREE.MeshLambertMaterial({ color, flatShading: true });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    this.group.add(mesh);
    this.geometries.push(geometry);
    this.materials.push(material);
  }

  canWalk(x: number, z: number): boolean {
    if (Math.abs(x) > 4.45 || z < -3.4 || z > 3.65) return false;
    if (this.building.kind === 'centre' && Math.abs(x) < 2.85 && z > -2.25 && z < -0.92) return false;
    if (this.building.kind === 'centre' && x > 2.85 && x < 4.25 && z > -3.25 && z < -2.05) return false;
    if (this.building.kind === 'shop' && x > -0.45 && x < 3.65 && z > -2.3 && z < -0.92) return false;
    if (this.building.kind === 'house' && x < -1.3 && z > -2.35 && z < -0.35) return false;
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
